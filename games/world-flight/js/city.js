// city.js — the buildings round the camera, anywhere on Earth: which squares of the map are held, how much of each,
// where they stand, and how many are drawn. What each building is and looks like is worked out in shapes.js, in the
// map worker; facade.js draws it.
//
// The map comes in squares about two kilometres across (zoom 14). A building is the same shape at every distance; a
// square further off is only held with its larger buildings in it (LEAST), and only those large enough to see are
// drawn. Close by, a square also gets its kit: the small parts on the buildings (kit.js), kept by the part of the
// square they are in, the largest first, so that what is too small to see is not drawn.
//
// It answers to the same names as Tokyo Flight's built-in city, so the rest of the page is the same.
import * as THREE from 'three';
import { frameAt, geoToWorld, worldToGeo, tileLon, tileLat, lonTile, latTile, tileMetres, wrapX } from './geo.js';
import { photoUrl } from './net.js';
import { skylinesNear } from './skylines.js';
import { SHARED, BOX, POST, styleTexture, bodyMaterial, shadowMaterial, heightMaterial, kitMaterial, kitShadowMaterial, loadSkins } from './facade.js';
import { rimReady, rimMesh, maskMesh } from './rim.js';
import { inRuns, viewIn } from './fly/runs.js';

const DEEP = 13;                   // the zoom of the ground's tiles from which its heights get no finer
const DEEP_SHORE = 16;             // and beside the sea, where the ground comes down to the water within a cell or two of its grid (terrain.js, shoreShare)
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const FOCAL = 960;                 // pixels per radian-ish on the 1000-pixel screen detail is judged against (55 degree lens)
const BZ = 14;                     // the zoom buildings are read at (the deepest the map tiles go)
const LEAST = [0, 6, 13, 26, 52];  // how big (metres, as seen from the air) the smallest building in each version of a square is
const LO = -60, RANGE = 1200;      // the heights fly/roofs.js reads back (metres)
const _view = new THREE.Frustum(), _box = new THREE.Box3();

export class OsmCity {
  constructor({ maps, camera, renderer = null, px = 6, far = 9000, full = true, kit = 700, skin = 512, aniso = 8, shadows = true, fill = true, sky = 0, most = 200, onChange = () => {}, perFrame = () => 2, jobs = 5, cells = 1 }) {
    this.maps = maps; this.camera = camera; this.renderer = renderer; this.onChange = onChange; this.castShadows = shadows; this.ahead = null; this.old = []; this.lots = 0;
    this.px = px; this.detail = 1; this.near = 0; this.reach = this.reach0 = far; this.full = full; this.kitReach = kit; this.perFrame = perFrame; this.jobs = jobs; this.skin = skin; this.aniso = aniso; this.fill = fill; this.sky = sky; this.round = 0; this.most = most * 1e6; this.thrift = 1; this.cells = cells;
    this.group = new THREE.Group(); this.group.name = 'city'; this.group.matrixAutoUpdate = false; if (cells > 1) this.group.updateMatrixWorld = () => {};          // (every mesh is given its place when it is made)
    this.madeUp = new THREE.Group(); this.madeUp.name = 'where filled-in buildings stand'; this.madeUp.matrixAutoUpdate = false; this.onMade = null;         // for the trees: whoever sets onMade shows madeUp in the picture they read (rim.js)
    this.sets = []; this.bridges = null;                // (names the streamed city of Tokyo Flight has; nothing here)
    this.stats = { buildings: 0, tiles: 0, open: 1, bytes: 0, failed: 0, all: 0, kit: 0 };
    this.eyeHeight = 1e9; this.errorTarget = 0; this.hold = false;
    this.groundAt = null;                               // (lat, lon) -> { elev, z }: the ground under a place, and how fine the data was
    this.tiles = new Map(); this.busy = 0; this.ready = []; this.queue = []; this.at = new THREE.Vector3(1e9, 0, 1e9); this.key = '';
    this._g = {}; this._low = new Float64Array(16); this._v = new THREE.Vector3(); this._f = new THREE.Frustum(); this._m = new THREE.Matrix4(); this.seatAt = 0; this.rev = 0; this.last = 0; this.young = [];
    renderer?.domElement.addEventListener('webglcontextrestored', () => this.clear());         // (what was sent to the card is not kept here)
  }

  tile(x, y) {
    const k = x + '_' + y; let t = this.tiles.get(k);
    if (!t) {
      t = { k, x, y, latC: tileLat(y + 0.5, BZ), lonC: tileLon(x + 0.5, BZ), c: new THREE.Vector3(), d: 1e9, band: -1, want: -1, loading: -1, body: null, kit: null, kitAsked: false, zoom: -1, empty: false, failed: 0 };
      t.width = tileMetres(BZ, t.latC); geoToWorld(t.latC, t.lonC, 0, t.c);
      // its true size on the ground, east-west and north-south: measured, not taken from a round Earth (they differ
      // by a few metres in two kilometres, and neighbouring squares must meet)
      const a = geoToWorld(t.latC, tileLon(x, BZ), 0, this._v).clone(), b = geoToWorld(t.latC, tileLon(x + 1, BZ), 0, this._v).clone();
      const c = geoToWorld(tileLat(y, BZ), t.lonC, 0, this._v).clone(), d = geoToWorld(tileLat(y + 1, BZ), t.lonC, 0, this._v);
      t.wx = a.distanceTo(b); t.wz = c.distanceTo(d);
      this.tiles.set(k, t);
    }
    return t;
  }
  away(t, cam) { const S = t.width / 2; return Math.hypot(Math.max(Math.abs(cam.x - t.c.x) - S, 0), Math.max(Math.abs(cam.z - t.c.z) - S, 0)); }
  get k() { return (this.px * this.detail * this.thrift) / FOCAL; }                  // metres of building per metre away that can just be seen
  // the photograph under a square, for the colours of its roofs: the finer the more of its small buildings are held
  photo(t, v) { const n = v === 0 ? 4 : v === 1 ? 2 : 1, z = BZ + Math.log2(n), urls = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) urls.push(photoUrl(z, t.x * n + i, t.y * n + j)); return { n, urls, plan: this.fill && v < 3 ? (n === 2 ? { n, urls } : this.photo(t, 1).plan) : null }; }
  // which version of a square is wanted at a distance: the lightest that leaves out nothing that would be drawn
  version(d) { const s = d * this.k; let v = 0; while (v + 1 < LEAST.length && LEAST[v + 1] <= s) v++; return v; }

  update() {
    const cam = this.camera.position, now = performance.now(), dt = Math.min(now - this.last, 100); this.last = now;
    // over the densest cities the memory set aside is not enough for everything three dots high: then it has to be a
    // little higher, everywhere alike, and slowly, so that nothing is seen to go. (Not while squares are still being
    // made: the lighter ones that will free the memory may be among them.)
    const full = this.stats.bytes / this.most; if (full > 1 && ((!this.queue.length && !this.busy) || full > 1.3)) this.thrift = Math.min(this.thrift + dt * 6e-5, 2.4); else if (full < 0.72 && this.thrift > 1 && !this.queue.length && !this.busy) this.thrift = Math.max(this.thrift - dt * 2e-5, 1);
    SHARED.uGrow.value.set(this.k, this.reach, (2.2 * this.detail) / FOCAL, this.kitReach); SHARED.uEye.value.copy(cam);
    const key = `${this.reach.toFixed(0)}|${(this.px * this.detail).toFixed(3)}|${(this.thrift * 12) | 0}|${this.rev}`, moved = Math.hypot(cam.x - this.at.x, cam.z - this.at.z);
    if (moved > 150 || key !== this.key) { this.at.copy(cam); this.key = key; this.survey(cam); }
    while (this.busy < this.jobs && this.queue.length) this.load(this.queue.shift());
    this.settle(now); this.sweep(now);
    for (let i = this.young.length - 1; i >= 0; i--) { const a = this.young[i]; a.value = Math.min(1, a.value + dt / 900); if (a.value >= 1) { this.young.splice(i, 1); this.onChange(); } }
    this.reseat(performance.now(), dt);
    this.cut(cam);
  }

  // what is wanted from here, nearest first; what has been left behind
  survey(cam) {
    const g = worldToGeo(cam, this._g), n = 2 ** BZ, W = tileMetres(BZ, g.lat), cx = Math.floor(lonTile(g.lon, BZ)), cy = Math.floor(latTile(g.lat, BZ)), R = Math.min(Math.ceil(this.reach / W) + 1, 14);
    const want = [], tight = this.stats.bytes > this.most; let gone = false;
    for (let y = Math.max(cy - R, 0); y <= Math.min(cy + R, n - 1); y++) for (let x = cx - R; x <= cx + R; x++) {
      const t = this.tile(x, y); t.d = this.away(t, cam); if (t.d >= this.reach) continue;
      const v = this.version(t.d);
      if (!t.empty && t.failed < 2 && (t.loading < 0 || t.loading > v) && (t.band < 0 || t.band > v) && !(t.got <= v)) { t.want = v; want.push(t); }          // (got: has arrived, but does not stand yet)
    }
    // the skylines beyond that: only the squares their towers stand in
    const far = this.sky * Math.min(1, this.reach / this.reach0), stamp = ++this.round;
    if (far > this.reach) for (const s of skylinesNear(g.lat, g.lon, far)) {
      const w = tileMetres(BZ, s.lat), u = lonTile(s.lon, BZ), q = latTile(s.lat, BZ), r = s.r / w;
      for (let y = Math.floor(q - r); y <= q + r; y++) for (let x = Math.floor(u - r); x <= u + r; x++) {
        const e = Math.hypot(Math.max(x - u, u - x - 1, 0), Math.max(y - q, q - y - 1, 0)); if (e > r) continue;
        const t = this.tile(x, y); if (t.sky === stamp) continue; t.sky = stamp; t.d = this.away(t, cam); if (t.d < this.reach || t.d >= far) continue;
        const v = this.version(t.d); if (!t.empty && t.failed < 2 && t.loading < 0 && (t.band < 0 || t.band > v) && !(t.got <= v)) { t.want = v; want.push(t); }
      }
    }
    for (const t of this.tiles.values()) {
      t.d = this.away(t, cam);
      // (a square with a tower in it is kept for as long as the tower can be seen)
      const keep = Math.max(this.reach * 1.25 + 700, t.sky === stamp ? far * 1.1 : t.body ? Math.min(far, (this.reach * t.body.b.scores[0]) / 45) : 0);
      if (t.d > keep) { if (t.body) { this.drop(t); gone = true; } this.tiles.delete(t.k); continue; }
      // far enough again for a lighter version (sooner when memory is short: else more and more is hidden and nothing freed)
      if (t.band >= 0 && t.loading < 0) { const v = this.version(Math.max(tight ? t.d * 0.94 - 40 : t.d * 0.74 - 300, 0)); if (v > t.band && t.got !== v) { t.want = v; want.push(t); } }
    }
    // (when memory is short, first those that free some)
    want.sort(tight ? (a, b) => (b.band >= 0 && b.want > b.band) - (a.band >= 0 && a.want > a.band) || a.d - b.d : (a, b) => a.d - b.d); this.queue = want;
    if (gone) this.onChange();
  }

  load(t) {
    const v = t.want; if (v < 0 || t.loading === v) return;
    t.loading = v; this.busy++;
    this.maps.ask(BZ, t.x, t.y, { buildings: true }, { least: LEAST[v], width: [t.wx, t.wz], geo: { x: wrapX(t.x, BZ), y: t.y, lat: t.latC, lon: t.lonC }, photo: this.photo(t, v) }, 50 - t.d / 1000, () => t.loading !== v || this.tiles.get(t.k) !== t).then((m) => {          // (let go of when it is no longer wanted: one square the server cannot deliver must not hold the others up)
      this.busy--;
      if (t.loading !== v) return;
      t.loading = -1;
      if (!m) { t.failed++; this.stats.failed++; return; }
      if (this.tiles.get(t.k) !== t) return;            // left behind meanwhile (or left and come back to: then another asks for it)
      if (!m.buildings) { if (v === 0) t.empty = true; if (t.body) { this.drop(t); this.onChange(); } t.band = v; return; }
      t.got = v; this.ready.push({ t, v, b: m.buildings, i: 0, zoom: 99, lo: 1e9, hi: -1e9 });
    });
  }

  // What has arrived is stood on the ground a slice at a time, given to the card a part at a time (ahead.js), and then
  // put into the scene, one square a frame. `lots`: milliseconds a frame for all this while nothing is on screen yet: then
  // as many squares as fit into that time, for a town has fifty of them and must be there when the picture opens.
  settle(now) {
    if (this.hold || !this.ready.length) return;
    let left = this.lots ? 99 : this.perFrame(); const until = now + 1.2 + this.lots;
    while (this.ready.length && left > 0) {
      const r = this.ready[0]; if (!this.tiles.has(r.t.k)) { if (r.g) this.old.push(r.g); this.ready.shift(); continue; }
      if (!this.stand(r, until)) return;
      r.g ||= this.shape(r); if (this.ahead && !this.ahead.parts(r.g, (r.at ||= {}), Math.max(until, performance.now() + 2))) return;
      this.ready.shift(); this.show(r); left -= 4; this.onChange();
    }
  }
  // Find the ground under each building of a square, until the time is up; true when all are done. Where there are many
  // corners to ask for, the ground is read once on a grid over the square (as fine as the height data near by, half as
  // fine further off) and the corners are taken from that.
  stand(r, until) {
    const { t, b } = r, S = b.style, F = b.feet, low = this._low;
    if (r.n === undefined) { const n = r.v > 0 ? 64 : 128; r.n = this.groundAt && b.count + F.length / 2 > n * n * 1.3 ? n : 0; r.row = 0; if (r.n) r.grid = new Float32Array((n + 1) ** 2); }
    const N = r.n, H = r.grid;
    for (; r.row <= N && N; r.row++) {
      if (performance.now() > until) return false;
      const lat = tileLat(t.y + clamp(r.row / N, 1e-5, 1 - 1e-5), BZ); for (let i = 0; i <= N; i++) { const g = this.groundAt(lat, tileLon(t.x + clamp(i / N, 1e-5, 1 - 1e-5), BZ)); H[r.row * (N + 1) + i] = g.elev; if (g.shore) r.shore = true; if (g.z < r.zoom) r.zoom = g.z; }
    }
    const under = (x, z) => {
      const u = x / t.wx + 0.5, v = z / t.wz + 0.5; if (!N) return this.groundAt(tileLat(t.y + v, BZ), tileLon(t.x + u, BZ)).elev;
      const a = clamp(u, 0, 1) * N, c = clamp(v, 0, 1) * N, i = Math.min(Math.floor(a), N - 1), j = Math.min(Math.floor(c), N - 1), p = a - i, q = c - j, k = j * (N + 1) + i;
      return (H[k] * (1 - p) + H[k + 1] * p) * (1 - q) + (H[k + N + 1] * (1 - p) + H[k + N + 2] * p) * q;
    };
    for (; r.i < b.count; r.i++) {
      if ((r.i & 31) === 31 && performance.now() > until) return false;
      const i = r.i, X = b.spot[i * 3], Z = b.spot[i * 3 + 1];
      let e = 0;
      if (this.groundAt) {
        if (N) e = under(X, Z); else { const g = this.groundAt(tileLat(t.y + Z / t.wz + 0.5, BZ), tileLon(t.x + X / t.wx + 0.5, BZ)); e = g.elev; if (g.shore) r.shore = true; if (g.z < r.zoom) r.zoom = g.z; }
        // on a slope it stands on the lowest ground under its corners (its walls go into the hill), never in the air;
        // but one corner over a river bank does not pull a palace down with it
        const f0 = b.feetAt[i], f1 = b.feetAt[i + 1];
        if (f1 > f0) {
          let n = 0; low[n++] = e; for (let f = f0; f < f1; f++) low[n++] = under(F[f * 2], F[f * 2 + 1]);
          for (let a = 1; a < n; a++) { const v = low[a]; let q = a - 1; while (q >= 0 && low[q] > v) { low[q + 1] = low[q]; q--; } low[q + 1] = v; }
          // (a wide one may stand as far above its lowest corner as its walls go down)
          e = b.deep[i] > 3 ? Math.min(low[0] + b.deep[i] - 0.4, low[n >> 1]) : low[0];
        }
      }
      if (b.base[i] < -4000) e = 0;                  // (a bridge: its heights are above the sea)
      if (e < r.lo) r.lo = e; if (e > r.hi) r.hi = e;
      // (a part of a building may start above the ground)
      const h = Math.min(Math.max(Math.round((e + Math.max(b.base[i], 0) + 1000) / 0.02), 0), 16777215); for (let l = b.lines[i]; l < b.lines[i + 1]; l++) { S[l * 32 + 20] = h & 255; S[l * 32 + 21] = (h >> 8) & 255; S[l * 32 + 22] = h >> 16; }
    }
    t.deep = r.shore ? DEEP_SHORE : DEEP;          // (what reseat goes on to)
    return true;
  }

  shape(r) {
    const { t, v, b } = r, g = new THREE.BufferGeometry(), free = function () { this.array = null; }, at = (name, a, k) => { const q = new THREE.BufferAttribute(a, k); q.onUpload(free); g.setAttribute(name, q); return a.byteLength; };
    r.split = this.cells > 1 && v < 3 && b.count > 60 ? this.divide(t, b) : null; r.wide = b.index.BYTES_PER_ELEMENT;
    r.bytes = at('aPos', b.a, 4) + at('aNor', b.b, 4) + at('aSty', b.c, 2) + b.style.byteLength + b.index.byteLength; const index = new THREE.BufferAttribute(b.index, 1); index.onUpload(free); g.setIndex(index);
    return g;
  }
  show({ t, v, b, zoom, lo, hi, g, split, wide, bytes }) {
    this.counted = null;
    const first = !t.body, age = { value: first ? 0 : 1 }, tex = styleTexture(b.style, b.styleW, b.styleH), mesh = new THREE.Mesh(g, bodyMaterial(tex, age, this.full));
    if (first) this.young.push(age);
    mesh.customDepthMaterial = shadowMaterial(tex, age); mesh.matrixAutoUpdate = false; mesh.castShadow = this.castShadows; mesh.receiveShadow = true;
    if (t.body) this.unload(t); else { this.stats.tiles++; }
    t.body = { mesh, tex, age, b, bytes, drawn: -1, count: b.count, height: null, seat: null, made: null }; t.band = v; t.zoom = zoom; if (t.got === v) t.got = undefined;
    this.bounds(t, lo, hi); frameAt(t.latC, t.lonC, 0, mesh.matrix); mesh.matrixWorld.copy(mesh.matrix);
    if (split) { t.body.lots = split; mesh.userData.indexBytes = wide; this.parts(mesh, split); }
    this.group.add(mesh); if (this.ahead) this.renderer.initTexture(tex); this.stats.bytes += bytes; this.stats.all += b.count;
    if (this.onMade && b.made?.length) { this.madeUp.add((t.body.made = maskMesh(b.made, mesh.matrix))); this.onMade(); }
    for (const k of ['a', 'b', 'c', 'index', 'made']) b[k] = null;              // (the card has them; the style table is kept, for the ground under it changes)
    if (t.kit && v > 0) this.dropKit(t); else if (t.kit) this.dressKit(t);
  }
  // For phones: a square whose buildings are listed part by part, the largest first in each. Then what is behind the
  // camera is not drawn, and a far corner of a near square only with what is large enough there.
  divide(t, b) {
    const n = this.cells, of = Array.from({ length: n * n }, () => []), A = b.a, I = b.index;
    for (let i = 0; i < b.count; i++) { const x = clamp(Math.floor((b.spot[i * 3] / t.wx + 0.5) * n), 0, n - 1), z = clamp(Math.floor((b.spot[i * 3 + 1] / t.wz + 0.5) * n), 0, n - 1); of[z * n + x].push(i); }
    const index = new I.constructor(I.length), lots = []; let at = 0;
    for (const list of of) {
      if (!list.length) continue; const lot = { from: at, count: 0, scores: new Float32Array(list.length), ends: new Uint32Array(list.length), box: new THREE.Box3() }; let x0 = 32767, x1 = -32768, z0 = 32767, z1 = -32768;
      list.forEach((i, k) => {
        const a = i ? b.ends[i - 1] : 0, e = b.ends[i]; index.set(I.subarray(a, e), at); at += e - a; lot.scores[k] = b.scores[i]; lot.ends[k] = at;
        for (let q = a; q < e; q++) { const v = I[q] * 4, x = A[v], z = A[v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      });
      lot.box.min.set(x0 * 0.04, 0, z0 * 0.04); lot.box.max.set(x1 * 0.04, 0, z1 * 0.04); lots.push(lot);
    }
    b.index = index; return lots;
  }
  parts(mesh, lots) {
    inRuns(mesh, (add, cam, g) => {
      if (mesh.userData.whole) return false; viewIn(_view, cam, mesh.matrixWorld); const y = g.boundingBox;
      for (const l of lots) { if (!l.count) continue; _box.copy(l.box); _box.min.y = y.min.y; _box.max.y = y.max.y; if (_view.intersectsBox(_box)) add(l.from, l.count); }
    });
  }
  bounds(t, lo, hi) {
    const { mesh, b } = t.body, g = mesh.geometry; g.boundingBox = new THREE.Box3(new THREE.Vector3(b.lo[0], b.lo[1] + lo - 3, b.lo[2]), new THREE.Vector3(b.hi[0], b.hi[1] + hi, b.hi[2])); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); t.lo = lo; t.hi = hi;
  }
  // The nearest square whose ground has become finer since it was stood on it, a slice a frame. Far off only when it is
  // much finer; and one whose edge stays coarse is not tried again and again.
  reseat(now, dt) {
    if (!this.groundAt) return;
    if (!this.moving) {
      if (now < this.seatAt) return; let best = null;
      for (const t of this.tiles.values()) { if (!t.body || t.zoom >= t.deep || (best && t.d >= best.d) || now < (t.again || 0)) continue; const z = Math.min(this.groundAt(t.latC, t.lonC).z, t.deep); if (z > t.zoom && (t.d < 3000 || z > t.zoom + 1 || z === t.deep)) best = t; }
      if (!best) { this.seatAt = now + 120; return; } const b = best.body.b; this.moving = { t: best, body: best.body, b, v: best.band, i: 0, zoom: 99, lo: 1e9, hi: -1e9 };
    }
    const r = this.moving; if (r.t.body !== r.body) { this.moving = null; return; }
    if (!this.stand(r, now + 0.7)) return;
    this.moving = null; r.t.wait = r.zoom > r.t.zoom ? 500 : Math.min((r.t.wait || 500) * 2, 16000); r.t.again = now + r.t.wait; r.t.zoom = r.zoom; r.body.tex.needsUpdate = true; this.counted = null; this.bounds(r.t, r.lo, r.hi); this.onChange();
  }

  unload(t) { const o = t.body; if (o.made) { this.madeUp.remove(o.made); this.old.push(o.made.geometry); this.onMade?.(); } this.group.remove(o.mesh); this.old.push(o.mesh.geometry, o.tex, o.mesh.material, o.mesh.customDepthMaterial); if (o.height) this.old.push(o.height); this.stats.bytes -= o.bytes; this.stats.all -= o.count; t.body = null; }
  // What was left behind is off the picture at once and leaves the card a few pieces a frame: a whole city in one frame stopped the page.
  sweep(now) { for (let n = 0; this.old.length && (n < 6 || performance.now() < now + 1.5) && n < 40; n++) this.old.pop().dispose(); }
  drop(t) { if (t.kit) this.dropKit(t); if (t.body) { this.unload(t); this.stats.tiles--; } t.band = -1; }

  /* ---------------------------------------------------------------- the small parts */
  askKit(t) {
    t.kitAsked = true; this.busy++;
    this.maps.ask(BZ, t.x, t.y, { buildings: true }, { least: 0, kit: true, width: [t.wx, t.wz], geo: { x: wrapX(t.x, BZ), y: t.y, lat: t.latC, lon: t.lonC }, photo: this.photo(t, 0) }, 45 - t.d / 1000, () => !t.kitAsked || this.tiles.get(t.k) !== t).then((m) => {
      this.busy--; if (!m?.kit || !m.kit.n || this.tiles.get(t.k) !== t || !t.kitAsked) return;
      if (t.body && t.band === 0 && t.body.count !== m.kit.count) return;                // (made from other things than the body was: it would not fit)
      const K = m.kit, bins = []; for (let i = 0; i < K.boxes.length / 6; i++) { const [bin, from, n] = K.bins.subarray(i * 4, i * 4 + 3), q = K.boxes.subarray(i * 6, i * 6 + 6); bins.push({ round: bin >= 64, from, n, x: (q[0] + q[3]) / 2, y0: q[1], y1: q[4], z: (q[2] + q[5]) / 2, r: Math.hypot(q[3] - q[0], q[5] - q[2]) / 2, mesh: null }); }
      t.kit = { K, bins, body: null, mat: null, depth: null, bytes: 0, rim: null }; if (t.body && t.band === 0) this.dressKit(t);
    });
  }
  // its materials read the body's style table, so they are made for that body
  dressKit(t) { const k = t.kit; this.bareKit(k); k.body = t.body; k.mat = kitMaterial(t.body.tex, t.body.age); k.depth = kitShadowMaterial(t.body.tex, t.body.age); }
  bareKit(k) { if (k.rim) { this.group.remove(k.rim); this.old.push(k.rim.geometry); this.stats.bytes -= k.rim.userData.bytes; k.rim = null; } for (const b of k.bins) this.lift(k, b); k.mat?.dispose(); k.depth?.dispose(); k.mat = k.depth = k.body = null; }
  lift(k, b) { if (!b.mesh) return; this.group.remove(b.mesh); this.old.push(b.mesh.geometry); b.mesh = null; this.stats.bytes -= b.n * 24; }
  // the shade at the foot of the walls (its arrays are kept: a square stood anew on finer ground lays it again)
  layRim(t, k) { const K = k.K; k.rim = rimMesh(K.rim.slice(), K.rimIndex.slice(), t.body.mesh.matrix, t.body.mesh.geometry.boundingSphere, SHARED.uGrow); this.group.add(k.rim); this.stats.bytes += k.rim.userData.bytes; }
  dropKit(t) { if (t.kit) this.bareKit(t.kit); t.kit = null; t.kitAsked = false; }
  // The paint of the small parts is built beside the running picture, as soon as the first town is near; until it is
  // ready they are not laid. (Built by the first draw that needed it, it stopped the page for 0.7 s.) One mesh is kept
  // for good: with the last town out of reach the paint would be let go, and the next town would stop the page again.
  readyPaint() {
    this.paint = false; const done = () => { this.paint = true; }, scene = this.group.parent; if (!this.renderer || !scene?.isScene) { done(); return; }
    const g = new THREE.InstancedBufferGeometry(), four = (name, A, norm) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new A(4), 4, norm)); g.index = BOX.index; g.setAttribute('position', BOX.attributes.position); g.setAttribute('normal', BOX.attributes.normal);
    four('iA', Float32Array, false); four('iB', Float32Array, false); four('iC', Uint8Array, true); four('iD', Int8Array, false); g.instanceCount = 0;
    const m = this.keeper = new THREE.Mesh(g, kitMaterial(new THREE.DataTexture(new Uint8Array(4), 1, 1), { value: 0 })); m.receiveShadow = true;
    this.renderer.compileAsync(m, this.camera, scene).catch((e) => console.warn('precompile', e)).then(done);
  }
  // The three shaders that only the shadow maps and the picture of the heights (fly/roofs.js) wear are built beside the running
  // picture too, before the first draw of a town. `target`: any picture that is not the screen, for a shader is built for one or the other.
  readyDepths(target) {
    const r = this.renderer, scene = this.group.parent; if (this.depths || !r || !scene?.isScene) return this.depths;
    const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1), age = { value: 1 }, g = new THREE.BufferGeometry(), was = r.getRenderTarget(), all = [heightMaterial(tex, age, LO, RANGE)]; if (this.castShadows) all.push(shadowMaterial(tex, age), kitShadowMaterial(tex, age)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    r.setRenderTarget(target);           // (the shadow maps draw the far side of what is seen from in front, under the lights of the scene; the heights know no light)
    try { this.depths = Promise.all(all.map((m, i) => { if (i) m.side = THREE.BackSide; return r.compileAsync(new THREE.Mesh(g, m), this.camera, i ? scene : new THREE.Scene()); })); } catch (e) { this.depths = Promise.resolve(); console.warn('precompile', e); } finally { r.setRenderTarget(was); }
    return this.depths;
  }
  lay(t, k, b) {
    const base = b.round ? POST : BOX, g = new THREE.InstancedBufferGeometry(), K = k.K, at = (name, a, norm) => { const q = new THREE.InstancedBufferAttribute(a.slice(b.from * 4, (b.from + b.n) * 4), 4, norm); q.onUpload(function () { this.array = null; }); g.setAttribute(name, q); };
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); at('iA', K.a, false); at('iB', K.b, false); at('iC', K.c, true); at('iD', K.d, false); g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(b.x, (b.y0 + b.y1 + t.lo + t.hi) / 2, b.z), Math.hypot(b.r, (b.y1 - b.y0 + t.hi - t.lo) / 2) + 2);
    const m = (b.mesh = new THREE.Mesh(g, k.mat)); m.customDepthMaterial = k.depth; m.matrixAutoUpdate = false; m.matrix.copy(t.body.mesh.matrix); m.matrixWorld.copy(m.matrix); m.castShadow = this.castShadows; m.receiveShadow = true; m.userData.kit = true;
    this.group.add(m); this.stats.bytes += b.n * 24;
  }

  // Draw only the buildings, and the small parts, that are large enough to see from here. They are drawn before the
  // ground, the nearest first: the ground costs the card the most of all, and what stands in front of it saves that.
  cut(cam) {
    const k = this.k, kk = SHARED.uGrow.value.z, R = this.kitReach; let n = 0, bits = 0, laid = 0;
    // (a few metres further on it would come out the same: a phone saves itself the counting)
    if (this.cells > 1) { const L = this.counted; if (L && Math.abs(k / L[3] - 1) < 0.01 && Math.hypot(cam.x - L[0], cam.y - L[1], cam.z - L[2]) < 6) return; this.counted = [cam.x, cam.y, cam.z, k]; }
    for (const t of this.tiles.values()) {
      const o = t.body; if (!o) continue;
      if (o.lots) {
        const lx = cam.x - t.c.x, lz = cam.z - t.c.z, up = Math.max(cam.y - t.c.y - (t.hi || 0) - 60, 0); let near = 1e9, some = 0;
        for (const l of o.lots) {
          const B = l.box, d = Math.hypot(Math.max(B.min.x - lx, lx - B.max.x, 0), Math.max(B.min.z - lz, lz - B.max.z, 0), up), min = d * k, S = l.scores; if (d < near) near = d;
          let p = 0, q = S.length; while (p < q) { const mid = (p + q) >> 1; if (S[mid] >= min) p = mid + 1; else q = mid; }
          l.count = p ? l.ends[p - 1] - l.from : 0; some += p;
        }
        o.mesh.renderOrder = -1 + Math.min(near, 90000) * 1e-5; o.mesh.visible = some > 0; n += some;
        continue;
      }
      const d = Math.hypot(this.away(t, cam), Math.max(cam.y - t.c.y - (t.hi || 0) - 60, 0)), min = d * k, sc = o.b.scores;
      let lo = 0, hi = o.count;                     // how many are at least `min` (they are in falling order)
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sc[mid] >= min) lo = mid + 1; else hi = mid; }
      o.mesh.renderOrder = -1 + Math.min(d, 90000) * 1e-5;
      if (lo !== o.drawn) { o.drawn = lo; o.mesh.visible = lo > 0; o.mesh.geometry.setDrawRange(0, lo ? o.b.ends[lo - 1] : 0); }
      n += lo;
      if (!this.full || t.band !== 0) continue;
      if (d < R + 1500 && this.paint === undefined) this.readyPaint();
      if (d < R + 250 && !t.kitAsked && this.busy < this.jobs + 1) this.askKit(t); else if (d > R + 900 && t.kitAsked) this.dropKit(t);
      if (!t.kit?.body) continue;
      if (t.kit.K.rim.length && rimReady()) { if (!t.kit.rim && d < R && !laid) { laid++; this.layRim(t, t.kit); } if (t.kit.rim) t.kit.rim.visible = d < R; }
      const lx = cam.x - t.c.x, lz = cam.z - t.c.z;
      for (const b of t.kit.bins) {
        const e = Math.hypot(Math.max(Math.hypot(lx - b.x, lz - b.z) - b.r, 0), Math.max(cam.y - t.c.y - t.hi - b.y1, 0));
        if (e > R) { if (e > R * 1.35 && b.mesh) this.lift(t.kit, b); else if (b.mesh) b.mesh.visible = false; continue; }
        if (!b.mesh) { if (laid > 2 || !this.paint) continue; laid++; this.lay(t, t.kit, b); this.onChange(); }
        const S = t.kit.K.size, m = e * kk; let p = b.from, q = b.from + b.n; while (p < q) { const h = (p + q) >> 1; if (S[h] >= m) p = h + 1; else q = h; }
        const c = p - b.from; b.mesh.renderOrder = o.mesh.renderOrder; b.mesh.visible = c > 0; b.mesh.geometry.instanceCount = c; bits += c;
      }
    }
    this.stats.buildings = n; this.stats.kit = bits;
  }

  // for fly/roofs.js: every square in its version coloured by height (on), or back as it was; the kit stays out of it
  heights(on) {
    for (const t of this.tiles.values()) {
      const o = t.body; if (!o) continue;
      if (o.lots) { o.mesh.userData.whole = on; if (on) o.mesh.geometry.setDrawRange(0, Infinity); }
      if (on) { o.look = o.mesh.material; o.mesh.material = o.height ??= heightMaterial(o.tex, o.age, LO, RANGE); } else if (o.look) { o.mesh.material = o.look; o.look = null; }
      if (t.kit?.rim) { const m = t.kit.rim; if (on) { m.userData.was = m.visible; m.visible = false; } else if (m.userData.was !== undefined) { m.visible = m.userData.was; m.userData.was = undefined; } }
      if (t.kit) for (const b of t.kit.bins) if (b.mesh) { if (on) { b.was = b.mesh.visible; b.mesh.visible = false; } else if (b.was !== undefined) { b.mesh.visible = b.was; b.was = undefined; } }
    }
  }

  // the page has moved its origin: every square goes back where it belongs
  rebase() {
    for (const t of this.tiles.values()) {
      geoToWorld(t.latC, t.lonC, 0, t.c); if (!t.body) continue;
      const M = t.body.mesh; frameAt(t.latC, t.lonC, 0, M.matrix); M.matrixWorld.copy(M.matrix); for (const m of [t.body.made, t.kit?.rim]) if (m) { m.matrix.copy(M.matrix); m.matrixWorld.copy(M.matrix); }
      if (t.kit) for (const b of t.kit.bins) if (b.mesh) { b.mesh.matrix.copy(M.matrix); b.mesh.matrixWorld.copy(M.matrix); }
    }
    this.at.set(1e9, 0, 1e9);
  }

  clear() { this.maps.leave?.(); for (const t of this.tiles.values()) this.drop(t); this.tiles.clear(); this.queue.length = 0; for (const r of this.ready) if (r.g) this.old.push(r.g); this.ready.length = 0; this.young.length = 0; this.moving = null; this.at.set(1e9, 0, 1e9); this.rev++; }
  pushQueues() {}
  get pending() { return this.queue.length + this.busy + this.ready.length; }
  get loading() { return this.pending > 0; }
  start() { loadSkins(this.skin, this.aniso); }
}
export const HEIGHTS = { LO, RANGE };
