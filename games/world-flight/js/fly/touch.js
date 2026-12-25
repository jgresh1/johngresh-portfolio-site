// touch.js — bridges and trees an aircraft can fly into.
//
// Houses are looked up in a picture of the heights (roofs.js). That will not do here: a bridge has air under it, and a
// tree is thinner than its picture. The bridges are therefore kept as the blocks and bars they are drawn from
// (bridges.js, solids), and the trees are asked of the shader that decides where they stand (trees.js, treeAt): the same
// one, over a list of squares ahead of the aircraft, read back without waiting for it.
//
// Both lean to the pilot's side. A tree is solid only in its thick part, a wing may brush the leaves. Near a runway
// trees count only below a line that rises gently from the runway's end, so that a low approach is not a trap.
import * as THREE from 'three';
import { ORIGIN, worldToGeo, geoToWorld } from '../geo.js';
import { solids, STRETCH } from '../bridges.js';
import { SPEC as KIND } from '../treekinds.js';

const STEP = 1.5, WING = 0.35;                 // metres between the points looked at along a wing; half as thick as a wing is taken to be, for a cable
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);

/* ------------------------------------------------------------------ the aircraft: lines from its middle to nose, tail and tips */
const forms = new WeakMap();
export function form(hit) {
  let f = forms.get(hit); if (f) return f;
  const mid = hit.filter((p) => Math.abs(p[0]) < 0.3), c = [0, 0, 0]; for (const p of mid) { c[1] += p[1] / mid.length; c[2] += p[2] / mid.length; }
  const pts = [c], lines = hit.map((p) => [c, p]); let R = 0;
  for (const p of hit) { const l = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), n = Math.max(Math.ceil(l / STEP), 1); for (let i = 1; i <= n; i++) pts.push(c.map((v, k) => v + ((p[k] - v) * i) / n)); R = Math.max(R, Math.hypot(...p)); }
  const flat = new Float64Array(pts.length * 3), ends = new Float64Array(lines.length * 6); pts.forEach((p, i) => flat.set(p, i * 3)); lines.forEach(([a, b], i) => { ends.set(a, i * 6); ends.set(b, i * 6 + 3); });
  f = { n: pts.length, pts: flat, m: lines.length, ends, R, at: new Float64Array(pts.length * 3), to: new Float64Array(lines.length * 6) }; forms.set(hit, f); return f;
}
// the points of `src` turned by the quaternion q
function turned(src, q, out) {
  const { x, y, z, w } = q;
  for (let i = 0; i < src.length; i += 3) {
    const a = src[i], b = src[i + 1], c = src[i + 2], tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
    out[i] = a + w * tx + y * tz - z * ty; out[i + 1] = b + w * ty + z * tx - x * tz; out[i + 2] = c + w * tz + x * ty - y * tx;
  }
  return out;
}

/* ------------------------------------------------------------------ bridges */
// how near two straight pieces come to each other, squared (Ericson, Real-Time Collision Detection, 5.1.9)
export function apart(p, d1, q, d2) {
  const rx = p[0] - q[0], ry = p[1] - q[1], rz = p[2] - q[2], a = d1[0] * d1[0] + d1[1] * d1[1] + d1[2] * d1[2], e = d2[0] * d2[0] + d2[1] * d2[1] + d2[2] * d2[2], f = d2[0] * rx + d2[1] * ry + d2[2] * rz;
  let s = 0, t = 0;
  if (a < 1e-9) t = e < 1e-9 ? 0 : clamp(f / e, 0, 1);
  else {
    const c = d1[0] * rx + d1[1] * ry + d1[2] * rz;
    if (e < 1e-9) s = clamp(-c / a, 0, 1);
    else { const b = d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2], k = a * e - b * b; s = k > 1e-9 ? clamp((b * f - c * e) / k, 0, 1) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } }
  }
  const x = rx + d1[0] * s - d2[0] * t, y = ry + d1[1] * s - d2[1] * t, z = rz + d1[2] * s - d2[2] * t; return x * x + y * y + z * z;
}

let turn = 0;                                   // (which question this is: a part that lies in two stretches is taken once)
const near = { blocks: [], bars: [] }, A = [0, 0, 0], DA = [0, 0, 0], DB = [0, 0, 0], LO = [0, 0, 0], HI = [0, 0, 0];
// Does an aircraft of that form hit the bridge B? c: its middle, as metres along the bridge, height above the sea and metres
// to the right; move: how far it has come since it was last asked, in the same measure; drawn(piece): is that piece on screen.
export function strikes(B, F, q, c, move, drawn = null) {
  const go = Math.hypot(move[0], move[1], move[2]), R = F.R + go + 1;
  if (c[1] - R > B.high || c[1] + R < B.low || Math.abs(c[2]) - R > B.wide || Math.abs(c[0]) - R > B.E) return false;
  // the aircraft, turned, in the bridge's own measure (along it x·dx + z·dz, to its right z·dx − x·dz), and the box it fills on its way
  const { dx, dz } = B.B, P = turned(F.pts, q, F.at), L = turned(F.ends, q, F.to);
  for (const Q of [P, L]) for (let i = 0; i < Q.length; i += 3) { const x = Q[i], z = Q[i + 2]; Q[i] = x * dx + z * dz; Q[i + 2] = z * dx - x * dz; }
  for (let k = 0; k < 3; k++) { let lo = 1e9, hi = -1e9; for (let i = k; i < P.length; i += 3) { const v = P[i]; if (v < lo) lo = v; if (v > hi) hi = v; } LO[k] = c[k] + lo - Math.max(move[k], 0) - 0.5; HI[k] = c[k] + hi - Math.min(move[k], 0) + 0.5; }
  // what is within it
  const blocks = near.blocks, bars = near.bars; blocks.length = bars.length = 0; turn++;
  for (let i = Math.max(Math.floor((LO[0] + B.E) / STRETCH), 0), n = Math.min(Math.floor((HI[0] + B.E) / STRETCH), B.rows.length - 1); i <= n; i++) {
    for (const x of B.rows[i].blocks) if (x.turn !== turn && x.s0 < HI[0] && x.s1 > LO[0] && x.v0 < HI[2] && x.v1 > LO[2] && Math.max(x.hi0, x.hi1) > LO[1] && Math.min(x.lo0, x.lo1) < HI[1] && (!drawn || drawn[x.piece])) { x.turn = turn; blocks.push(x); }
    for (const x of B.rows[i].bars) { const { p, q: e, r } = x; if (x.turn !== turn && Math.min(p[0], e[0]) - r < HI[0] && Math.max(p[0], e[0]) + r > LO[0] && Math.min(p[2], e[2]) - r < HI[2] && Math.max(p[2], e[2]) + r > LO[2] && Math.max(p[1], e[1]) + r > LO[1] && Math.min(p[1], e[1]) - r < HI[1] && (!drawn || drawn[x.piece])) { x.turn = turn; bars.push(x); } }
  }
  if (!blocks.length && !bars.length) return false;
  const n = clamp(Math.ceil(go / 0.7), 1, 12);
  for (let k = 0; k < n; k++) {
    const back = k / n, cs = c[0] - move[0] * back, cy = c[1] - move[1] * back, cv = c[2] - move[2] * back;
    for (const b of blocks) for (let i = 0; i < P.length; i += 3) {
      const s = cs + P[i]; if (s < b.s0 || s > b.s1) continue; const v = cv + P[i + 2]; if (v < b.v0 || v > b.v1) continue;
      const t = (s - b.s0) / Math.max(b.s1 - b.s0, 1e-3), y = cy + P[i + 1]; if (y > b.lo0 + (b.lo1 - b.lo0) * t && y < b.hi0 + (b.hi1 - b.hi0) * t) return true;
    }
    if (bars.length) for (let i = 0; i < L.length; i += 6) {
      A[0] = cs + L[i]; A[1] = cy + L[i + 1]; A[2] = cv + L[i + 2]; DA[0] = L[i + 3] - L[i]; DA[1] = L[i + 4] - L[i + 1]; DA[2] = L[i + 5] - L[i + 2];
      for (const b of bars) { DB[0] = b.q[0] - b.p[0]; DB[1] = b.q[1] - b.p[1]; DB[2] = b.q[2] - b.p[2]; const r = b.r + WING; if (apart(A, DA, b.p, DB) < r * r) return true; }
    }
  }
  return false;
}

/* ------------------------------------------------------------------ trees */
const G = 128, C = 12.8, SHRUB = 7;             // squares of the table along each side, and their size in metres
// a tree's thick part: its share of the height, and of the crown's width (what has no leaves is mostly air)
const TOP = 0.88, FULL = 0.62, BARE = 0.42;

// Near a runway a tree counts only below this height above the runway: nothing beside it, and a line rising one in fifty from
// 60 m before its end. A normal approach comes in at one in twenty, and a poor one at one in thirty. s, d: metres along and beside.
export function allowed(s, d, length, half) {
  const out = Math.max(-s, s - length, 0); if (out > 3000) return Infinity;
  return 0.02 * Math.max(out - 60, 0) + Math.max(Math.abs(d) - (half + 38 + 0.15 * out), 0) / 7;
}

export class Wood {
  constructor(max = 26000) { this.t = new Float32Array(max * 8); this.start = new Int32Array(G * G + 1); this.order = new Int32Array(max); this.cell = new Int32Array(max); this.n = 0; this.max = max; this.high = -1e9; this.x0 = this.z0 = 0; }
  // o0, o1: the shader's list (trees.js, LIST_F); at: what the feet are counted from; strips: the runways near, { x, z, ux, uz, length, half, y0, y1 }
  fill(o0, o1, n, at, strips = []) {
    const t = this.t, S = this.start, cell = this.cell; this.x0 = at.x - (G * C) / 2; this.z0 = at.z - (G * C) / 2; this.high = -1e9; S.fill(0); let k = 0;
    for (let i = 0, p = 0; i < n && k < this.max; i++, p += 4) {
      const w = o0[p + 3]; if (!(w >= 0)) continue; const kind = Math.floor(w), K = KIND[kind]; if (!K || kind === SHRUB) continue;
      const h = K.h * o1[p + 1], foot = o0[p + 1] + at.y; if (!(h > 3.5)) continue; const x = o0[p] + at.x, z = o0[p + 2] + at.z; let top = foot + h * TOP;
      for (const r of strips) { const dx = x - r.x, dz = z - r.z, s = dx * r.ux + dz * r.uz, cap = allowed(s, dz * r.ux - dx * r.uz, r.length, r.half); if (cap < 80) top = Math.min(top, r.y0 + (r.y1 - r.y0) * clamp(s / r.length, 0, 1) + cap); }
      if (top < foot + 1.5) continue;
      const i0 = Math.floor((x - this.x0) / C), j0 = Math.floor((z - this.z0) / C); if (i0 < 0 || j0 < 0 || i0 >= G || j0 >= G) continue;
      const q = k * 8; t[q] = x - at.x; t[q + 1] = z - at.z; t[q + 2] = foot; t[q + 3] = foot + h * Math.max(K.low, 0.06); t[q + 4] = foot + h * TOP; t[q + 5] = K.r * o1[p] * (kind > SHRUB ? BARE : FULL); t[q + 6] = top; t[q + 7] = kind === 2 || kind === 4 ? 1 : 0;
      if (top > this.high) this.high = top; cell[k] = j0 * G + i0; S[cell[k] + 1]++; k++;
    }
    for (let i = 0; i < G * G; i++) S[i + 1] += S[i];
    const put = this.put ||= new Int32Array(G * G); put.set(S.subarray(0, G * G)); for (let i = 0; i < k; i++) this.order[put[cell[i]]++] = i;
    this.n = k; this.at = { x: at.x, y: at.y, z: at.z }; return k;
  }
  strikes(F, q, pos) {
    if (!this.n || pos.y - F.R > this.high) return false;
    const t = this.t, R = F.R + 6, x = pos.x - this.at.x, z = pos.z - this.at.z, i0 = Math.max(Math.floor((pos.x - R - this.x0) / C), 0), i1 = Math.min(Math.floor((pos.x + R - this.x0) / C), G - 1), j0 = Math.max(Math.floor((pos.z - R - this.z0) / C), 0), j1 = Math.min(Math.floor((pos.z + R - this.z0) / C), G - 1);
    let P = null;
    for (let j = j0; j <= j1; j++) for (let k = this.start[j * G + i0], e = this.start[j * G + i1 + 1]; k < e; k++) {
      const m = this.order[k] * 8; if (pos.y - F.R > t[m + 6]) continue; const dx = t[m] - x, dz = t[m + 1] - z, r = t[m + 5], far = F.R + r; if (dx * dx + dz * dz > far * far) continue;
      P ||= turned(F.pts, q, F.at);
      for (let i = 0; i < P.length; i += 3) {
        const y = pos.y + P[i + 1]; if (y > t[m + 6] || y < t[m + 2]) continue; const a = P[i] - dx, b = P[i + 2] - dz, low = t[m + 3], u = (y - low) / Math.max(t[m + 4] - low, 0.1);
        const w = u < 0 ? 0.4 : t[m + 7] ? Math.max(r * (1 - u), 0.4) : r * Math.sqrt(Math.max(1 - (2 * u - 1) ** 2, 0.02)); if (a * a + b * b < w * w) return true;
      }
    }
    return false;
  }
}

/* ------------------------------------------------------------------ both, in the running game */
const LW = 1024, SIDE = 16, CELLS = 96, ROWS = (CELLS * SIDE * SIDE) / LW, SQUARE = 6.4;        // (as trees.js counts them: pixels a row, squares along a cell, metres a square)
const BZ = 2 ** 14, _v = new THREE.Vector3(), _g = {};

export class Touch {
  constructor({ renderer, city, trees, airports }) {
    this.renderer = renderer; this.city = city; this.trees = trees; this.airports = airports; this.wood = new Wood(); this.has = false; this.busy = false; this.ok = true; this.t = this.tb = -1e9; this.cx = this.cz = 1e9; this.near = []; this.move = [0, 0, 0]; this.c = [0, 0, 0];
    renderer?.domElement?.addEventListener('webglcontextrestored', () => { this.busy = false; this.ok = true; this.has = false; });
  }

  // Now and then, with every frame's place: is a bridge near, and which trees stand ahead.
  update(flight, now) {
    if (now - this.tb > 250) { this.tb = now; this.look(flight.pos); }
    const T = this.trees; if (!T || !this.ok || this.busy) return;
    if (this.seen !== ORIGIN.rev) { this.seen = ORIGIN.rev; this.has = false; return; }          // (the page has moved its origin: the pictures of the land and its heights are drawn anew later in this frame, so they are read in the next)
    const V = Math.hypot(flight.vel.x, flight.vel.z); if (!T.group.visible || flight.agl > 130 + V * 0.5) { this.has = false; return; }
    if (this.has && now - this.t < 4000 && Math.hypot(flight.pos.x - this.cx, flight.pos.z - this.cz) < 90 + V * 0.6) return;
    this.t = now; this.cx = flight.pos.x; this.cz = flight.pos.z; this.ask(flight.pos, flight.vel, V);
  }
  // the bridges within a kilometre or so (two stand side by side in New York), and which of their pieces are on screen (a
  // piece stands with the square of houses it lies in). at, t: where the aircraft was, seen from this one, and when
  look(pos) {
    const g = worldToGeo(pos, _g), near = this.near; near.length = 0; if (!this.city.group.visible) return;
    for (const N of (this.list ||= solids().map((B) => ({ B, drawn: [], at: [0, 0, 0], t: -1e9 })))) {
      const B = N.B; if (Math.abs(g.lat - B.B.from[0]) > 0.05 || Math.abs(g.lon - B.B.from[1]) > 0.08) continue;
      const [s, v] = B.along(g.lat, g.lon); if (Math.abs(s) > B.E + 700 || Math.abs(v) > 700) continue;
      near.push(N); N.drawn = B.pieces.map(([la, lo]) => { const p = Math.sin((la * Math.PI) / 180), x = Math.floor(((lo + 180) / 360) * BZ), y = Math.floor((0.5 - Math.log((1 + p) / (1 - p)) / (4 * Math.PI)) * BZ); return !!this.city.tiles.get(x + '_' + y)?.body; });
    }
  }

  // 'bridge', 'tree' or nothing: what the aircraft is in at this moment
  hit(flight, points) {
    const F = form(points), pos = flight.pos;
    for (const N of this.near) {
      const B = N.B, g = worldToGeo(pos, _g), [s, v] = B.along(g.lat, g.lon), c = this.c, L = N.at, M = this.move, t = performance.now(); c[0] = s; c[1] = g.elev; c[2] = v;
      const known = t - N.t < 400 && Math.hypot(c[0] - L[0], c[1] - L[1], c[2] - L[2]) < 40; for (let i = 0; i < 3; i++) { M[i] = known ? c[i] - L[i] : 0; L[i] = c[i]; } N.t = t;
      if (strikes(B, F, flight.quat, c, M, N.drawn)) return 'bridge';
    }
    return this.has && this.rev === ORIGIN.rev && this.wood.strikes(F, flight.quat, pos) ? 'tree' : null;
  }

  make() {
    // (the lister's own shader with lists of its own: nothing new is built)
    const from = this.trees.lister.material, U = from.uniforms, V4 = (n, f) => Array.from({ length: n }, (_, i) => new THREE.Vector4(...f(i)));
    this.cells = new THREE.DataTexture(new Float32Array(256 * 4), 256, 1, THREE.RGBAFormat, THREE.FloatType);
    this.band = V4(10, (i) => (i ? [1e6, 0, 0, 0] : [0, 0, 0, 0])); this.eye = new THREE.Vector3();
    const own = { ...U, tCells: { value: this.cells }, uLevels: { value: V4(10, (i) => (i ? [0, 0, 1, 0] : [0, 9000, SIDE, 0])) }, uBands: { value: this.band }, uTreeEye: { value: this.eye } };
    this.mat = new THREE.ShaderMaterial({ glslVersion: from.glslVersion, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: own, vertexShader: from.vertexShader, fragmentShader: from.fragmentShader });
    const m = new THREE.Mesh(this.trees.lister.geometry, this.mat); m.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.add(m);
    this.rt = new THREE.WebGLRenderTarget(LW, ROWS, { count: 3, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.o0 = new Float32Array(LW * ROWS * 4); this.o1 = new Float32Array(LW * ROWS * 4);
  }
  // the cells nearest to the way the aircraft takes in the next three seconds
  choose(pos, vel) {
    const Q = this.mat.uniforms.uTreeGrid.value, size = SQUARE * SIDE, flat = (x, z) => [(Q.x * (x - Q.z) + Q.y * (z - Q.w)) / size, (Q.x * (z - Q.w) - Q.y * (x - Q.z)) / size], a = flat(pos.x, pos.z), b = flat(pos.x + vel.x * 3, pos.z + vel.z * 3);
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.max(dx * dx + dz * dz, 1e-6), mx = Math.floor((a[0] + b[0]) / 2), mz = Math.floor((a[1] + b[1]) / 2), out = [];
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const x = mx + i + 0.5 - a[0], z = mz + j + 0.5 - a[1], t = clamp((x * dx + z * dz) / l, 0, 1); out.push([Math.hypot(x - dx * t, z - dz * t), mx + i, mz + j]); }
    return out.sort((p, q) => p[0] - q[0]).slice(0, CELLS);
  }
  ask(pos, vel, V) {
    if (!this.mat) this.make();
    const r = this.renderer, list = this.choose(pos, vel), c = this.cells.image.data; list.forEach(([, x, z], i) => { c[i * 4] = x * SIDE; c[i * 4 + 1] = z * SIDE; }); this.cells.needsUpdate = true; this.band[0].y = list.length;
    const ahead = Math.min(V * 1.5, 400) / Math.max(V, 1); this.eye.set(pos.x + vel.x * ahead, pos.y, pos.z + vel.z * ahead);
    const was = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); try { r.render(this.scene, this.trees.listCam); } finally { r.setRenderTarget(was); r.autoClear = ac; r.shadowMap.autoUpdate = sh; }
    const rev = ORIGIN.rev, at = this.eye.clone(), strips = this.strips(at); this.busy = true;
    Promise.all([this.o0, this.o1].map((b, i) => r.readRenderTargetPixelsAsync(this.rt, 0, 0, LW, ROWS, b, undefined, i))).then(() => { this.busy = false; if (rev !== ORIGIN.rev) return; this.wood.fill(this.o0, this.o1, LW * ROWS, at, strips); this.rev = rev; this.has = true; }, (e) => { this.busy = false; this.ok = false; console.warn('trees ahead', e?.message || e); });
  }
  // the runways within reach, laid out flat in the page's own measure
  strips(at) {
    const out = []; for (const r of this.airports.all) {
      const A = geoToWorld(r.A[0], r.A[1], r.e0, _v), x = A.x, z = A.z, y0 = A.y, B = geoToWorld(r.B[0], r.B[1], r.e1, _v), l = Math.hypot(B.x - x, B.z - z); if (!(l > 1) || Math.hypot((x + B.x) / 2 - at.x, (z + B.z) / 2 - at.z) > l / 2 + 4200) continue;
      out.push({ x, z, ux: (B.x - x) / l, uz: (B.z - z) / l, length: l, half: r.half, y0, y1: B.y });
    }
    return out;
  }
}
