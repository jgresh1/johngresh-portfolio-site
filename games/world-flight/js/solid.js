// solid.js — the body of a building: its walls and its roof as triangles, in the small form the graphics card is given.
// Runs in the map worker. shapes.js decides what a building is and looks like; this builds it; kit.js adds the small
// things that are only drawn close by. The body is the same at every distance.
//
// A corner is 16 bytes: x and z in the square (4 cm), its height above the building's foot (2 cm), how far along its
// wall it is in window bays (1/64), which way it faces, what kind of surface it is and which side of the building,
// the line of the square's style table it reads, and how wide a bay is. The height of the ground is not in it: that is
// in the table (one number for the building), so a building is moved up or down by changing that number.
//
// A line of the table is 32 bytes (eight texels), what the whole building shares:
//   0 wall colour, how warm its lamps are          4 trim colour (frames, sills, cornices), how weathered
//   1 roof colour, covering + 16 x photo share     5 ground height (three bytes, 2 cm from -1000 m), how big it looks (16 log2)
//   2 windows + 16 x ground floor, storey height   6 accent colour (doors, shutters, awnings), flags
//     (dm), wall material + 16 x frame, share lit  7 window width and height and sill (of a bay, of a storey), height of
//   3 wall height (2 cm), the building's number      what stands round about (m)
import { earcut, inside, inset, attic, clipHalf, clamp, circle } from './plan.js?v=wf33';
import { ridges, outset } from './ridges.js?v=wf33';

export const SURF = { WALL: 0, FLAT: 1, SLOPE: 2, BLANK: 3, GABLE: 4, UNDER: 5, SMOOTH: 6, SEATS: 7 };
export const ROLE = { ANY: 0, FRONT: 1, SIDE: 2, REAR: 3, COURT: 4, PARTY: 5, MAIN: 6, GARAGE: 7 };        // (main: the wall with the front door in its first bay; garage: and with a garage door in the next two)
export const XZ = 0.04, YU = 0.02, FOOT = 14, SW = 64;            // metres to a step along and up; the lowest corner is 14 m under the foot; lines to a row of the table

const root = (v) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255);         // colours are kept as square roots, which shares the 256 steps out better among the dark ones
export class Out {
  constructor(n) {
    this.cap = Math.max(n, 256); this.n = 0; this.a = new Int16Array(this.cap * 4); this.b = new Int8Array(this.cap * 4); this.c = new Uint16Array(this.cap * 2);
    this.icap = this.cap * 2; this.ni = 0; this.idx = new Uint32Array(this.icap);
    this.scap = 1024; this.ns = 0; this.sty = new Uint8Array(this.scap * 32); this.sid = 0; this.line = new Uint8Array(32); this.fresh = true;
    this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; this.y0 = 0;
    this.turn = 0;                      // which way the building lies (0..255 for half a turn): its flat roofs are laid that way, in place of a bay's width
  }
  begin(line, y0) { this.line.set(line); this.y0 = y0; this.fresh = true; }
  // for a while, other colours or another covering: put(4, colour) and so on
  tone(at, c) { const L = this.line; L[at * 4] = root(c[0]); L[at * 4 + 1] = root(c[1]); L[at * 4 + 2] = root(c[2]); this.fresh = true; }
  cover(code, photo = 0) { this.line[7] = code + 16 * Math.round(clamp(photo, 0, 1) * 15); this.fresh = true; }
  with(f, g) { const was = this.line.slice(); f(this); this.fresh = true; g(); this.line.set(was); this.fresh = true; }
  put() {
    if (this.ns >= 65535) return;                       // (more lines than a corner can name: the rest share the last)
    if (this.ns >= this.scap) { this.scap *= 2; const B = new Uint8Array(this.scap * 32); B.set(this.sty); this.sty = B; }
    this.sty.set(this.line, this.ns * 32); this.sid = this.ns++; this.fresh = false;
  }
  more() { const n = Math.ceil(this.cap * 1.6), g = (A, k) => { const B = new A.constructor(n * k); B.set(A); return B; }; this.a = g(this.a, 4); this.b = g(this.b, 4); this.c = g(this.c, 2); this.cap = n; }
  v(x, y, z, nx, ny, nz, u, surf, bay = 0) {
    if (x + y + z !== x + y + z) throw new Error('a corner that is nowhere');          // (it would end up in the middle of the square, and the wall with it: the building is made plain instead)
    if (this.n >= this.cap) this.more();
    if (this.fresh) this.put();
    const i = this.n, q = i * 4, h = y - this.y0;
    this.a[q] = clamp(Math.round(x / XZ), -32767, 32767); this.a[q + 1] = clamp(Math.round((h + FOOT) / YU) - 32768, -32768, 32767); this.a[q + 2] = clamp(Math.round(z / XZ), -32767, 32767); this.a[q + 3] = clamp(Math.round(u * 64) - 32768, -32768, 32767);
    this.b[q] = Math.round(nx * 127); this.b[q + 1] = Math.round(ny * 127); this.b[q + 2] = Math.round(nz * 127); this.b[q + 3] = surf;
    this.c[i * 2] = this.sid; this.c[i * 2 + 1] = clamp(Math.round(bay * 256), 0, 65535);
    const lo = this.lo, hi = this.hi; if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z; if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
    return this.n++;
  }
  tri(a, b, c) { if (this.ni + 3 > this.icap) { this.icap = Math.ceil(this.icap * 1.6); const B = new Uint32Array(this.icap); B.set(this.idx); this.idx = B; } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  table() { const rows = Math.max(1, Math.ceil(this.ns / SW)), T = new Uint8Array(rows * SW * 32); T.set(this.sty.subarray(0, this.ns * 32)); return { data: T, width: SW * 8, height: rows }; }
}

// a building's line of the table, from how it is dressed
export function lineOf(d, seed, score) {
  const L = new Uint8Array(32), rgb = (at, c) => { L[at] = root(c[0]); L[at + 1] = root(c[1]); L[at + 2] = root(c[2]); }, b = (v) => Math.round(clamp(v, 0, 1) * 255);
  rgb(0, d.col); L[3] = b(d.warm); rgb(4, d.roof); L[7] = d.cover + 16 * Math.round(clamp(d.photo, 0, 1) * 15);
  L[8] = d.win + 16 * d.gnd; L[9] = clamp(Math.round(d.fl * 10), 15, 255); L[10] = d.mat + 16 * d.frame; L[11] = b(d.lit);
  const H = clamp(Math.round(d.wall / YU), 0, 65535), s = Math.floor(seed * 65535); L[12] = H & 255; L[13] = H >> 8; L[14] = s & 255; L[15] = s >> 8;
  rgb(16, d.trim); L[19] = b(d.age); const g = Math.round(1000 / YU); L[20] = g & 255; L[21] = (g >> 8) & 255; L[22] = (g >> 16) & 255; L[23] = clamp(Math.round(16 * Math.log2(Math.max(score, 1))), 0, 255);
  rgb(24, d.accent); L[27] = d.flags; L[28] = b(d.ww); L[29] = b(d.wh); L[30] = b(d.sill); L[31] = clamp(Math.round(d.canyon), 0, 255);
  return L;
}

// a flat piece with three or four corners, lit as one face, turned to face up (or outwards, if it stands upright)
export function face(o, pts, surf) {
  const a = pts[0], b = pts[1], c = pts[2];
  let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
  const flip = ny < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  nx /= l; ny /= l; nz /= l;
  const v0 = o.n; for (const p of pts) o.v(p[0], p[1], p[2], nx, ny, nz, 0, surf);
  if (!flip) { o.tri(v0, v0 + 1, v0 + 2); if (pts.length > 3) o.tri(v0, v0 + 2, v0 + 3); } else { o.tri(v0, v0 + 2, v0 + 1); if (pts.length > 3) o.tri(v0, v0 + 3, v0 + 2); }
}
// corners already put down (from v0 on, in the order of `flat`), joined into triangles that face up (or down)
export function mesh(o, flat, holeAt, v0, down = false) {
  const t = earcut(flat, holeAt);
  for (let q = 0; q + 2 < t.length; q += 3) {
    const a = t[q], b = t[q + 1], c = t[q + 2], cr = (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[c * 2] - flat[a * 2]) * (flat[b * 2 + 1] - flat[a * 2 + 1]);
    if ((cr > 0) !== down) o.tri(v0 + a, v0 + c, v0 + b); else o.tri(v0 + a, v0 + b, v0 + c);
  }
}
export function deck(o, P, holes, y, surf, down = false) {
  const flat = P.slice(), holeAt = []; for (const h of holes) { holeAt.push(flat.length / 2); for (let i = 0; i < h.length; i++) flat.push(h[i]); }
  const v0 = o.n; for (let i = 0; i < flat.length; i += 2) o.v(flat[i], y, flat[i + 1], 0, down ? -1 : 1, 0, 0, surf, o.turn);
  mesh(o, flat, holeAt, v0, down);
}
// Walls round a ring, from yBot (a height, or one for each wall) up to `top` (a height, or the roof's height over any spot).
//   bay: the width windows are spaced at (the wall is given a whole number of them); side(i): which side of the building
//   wall i is; br, F: lines across the building where the roof over the wall changes slope; skip: walls not drawn
export function walls(o, P, yBot, top, { bay = 0, surf = 0, br = null, F = null, skip = null, side = null } = {}) {
  const n = P.length / 2, fn = typeof top === 'function';
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.02 || (skip && skip(ax, az, bx, bz, i))) continue;
    const nx = dz / len, nz = -dx / len, y = Array.isArray(yBot) ? yBot[i] : yBot, role = side ? side(i) : 0; if (!fn && y >= top - 0.05) continue;
    let nb = bay ? Math.max(1, Math.round(len / bay)) : 0, sf = surf;
    if (sf === 0 && (role === ROLE.PARTY || !bay || len < Math.min(bay * 0.6, 1.5))) { sf = SURF.BLANK; nb = 0; }                 // too short a wall for a window, or one built against
    const w = nb ? len / nb : 0, code = sf + 8 * role;
    let ts = null;
    if (fn && br) { const da = ax * F.bx + az * F.bz, db = bx * F.bx + bz * F.bz; if (Math.abs(db - da) > 1e-6) for (const d of br) { const t = (d - da) / (db - da); if (t > 0.002 && t < 0.998) (ts ??= [0, 1]).push(t); } if (ts) ts.sort((p, q) => p - q); }
    ts ??= [0, 1];
    for (let q = 0; q + 1 < ts.length; q++) {
      const t0 = ts[q], t1 = ts[q + 1], x0 = ax + dx * t0, z0 = az + dz * t0, x1 = ax + dx * t1, z1 = az + dz * t1, y0 = fn ? top(x0, z0) : top, y1 = fn ? top(x1, z1) : top;
      const aT = o.v(x0, y0, z0, nx, 0, nz, nb * t0, code, w), aB = o.v(x0, y, z0, nx, 0, nz, nb * t0, code, w), bB = o.v(x1, y, z1, nx, 0, nz, nb * t1, code, w), bT = o.v(x1, y1, z1, nx, 0, nz, nb * t1, code, w);
      o.tri(aT, bB, aB); o.tri(aT, bT, bB);
    }
  }
}
// the sloping band between two rings with the same number of corners (a steep attic, a bowl of seats)
export function band(o, A, yA, B, yB, surf) {
  const n = A.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(o, [[A[i * 2], yA, A[i * 2 + 1]], [A[j * 2], yA, A[j * 2 + 1]], [B[j * 2], yB, B[j * 2 + 1]], [B[i * 2], yB, B[i * 2 + 1]]], surf); }
}
export function cone(o, P, y, cx, cz, yTop, surf) {
  const n = P.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(o, [[P[i * 2], y, P[i * 2 + 1]], [P[j * 2], y, P[j * 2 + 1]], [cx, yTop, cz]], surf); }
}
// a body turned on a lathe: prof is [how far out, how high] from the bottom up; its corners are lit as round
export function lathe(o, cx, cz, prof, sides, surf = SURF.SMOOTH, twist = 0) {
  const rows = prof.length, v0 = o.n;
  for (let k = 0; k < rows; k++) {
    const p = prof[Math.max(k - 1, 0)], q = prof[Math.min(k + 1, rows - 1)], dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1;
    for (let i = 0; i <= sides; i++) { const t = twist + (i / sides) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); o.v(cx + c * prof[k][0], prof[k][1], cz + s * prof[k][0], (c * dy) / l, -dr / l, (s * dy) / l, 0, surf); }
  }
  for (let k = 0; k + 1 < rows; k++) for (let i = 0; i < sides; i++) { const a = v0 + k * (sides + 1) + i, b = a + 1, c = a + sides + 1, d = c + 1; if (prof[k][0] > 1e-3) o.tri(a, c, b); if (prof[k + 1][0] > 1e-3) o.tri(b, c, d); }
}
export function domeProf(rad, y, rise, steps = 5, onion = 0) { const p = []; for (let i = 0; i <= steps; i++) { const t = (i / steps) * Math.PI / 2, b = onion * Math.sin(t * 2) * (1 - i / steps); p.push([rad * (Math.cos(t) + b), y + rise * Math.sin(t) * (1 + onion * 0.6 * (i / steps))]); } p[steps][0] = 0; return p; }
// a block standing on something (plant on a roof, a tower, a chimney): its walls and its top
export function prism(o, P, y0, y1, wallSurf, topSurf, bay = 0) { walls(o, P, y0, y1, { surf: wallSurf, bay }); deck(o, P, [], y1, topSurf); }

// a roof that is one shape pulled along the building (barrel, sawtooth, several spans), and how high it is over any spot
export const profAt = (prof, f) => { if (f <= prof[0][0]) return prof[0][1]; for (let i = 0; i + 1 < prof.length; i++) { const p = prof[i], q = prof[i + 1]; if (f <= q[0]) return p[1] + ((q[1] - p[1]) * (f - p[0])) / Math.max(q[0] - p[0], 1e-6); } return prof[prof.length - 1][1]; };
function stripRoof(o, P, F, prof, rise, top) {
  const hw = F.W / 2;
  for (let i = 0; i + 1 < prof.length; i++) {
    const f0 = prof[i][0], z0 = prof[i][1], f1 = prof[i + 1][0], z1 = prof[i + 1][1]; if (f1 - f0 < 1e-4) continue;
    const dA = F.mid + f0 * hw, dB = F.mid + f1 * hw;
    let Q = clipHalf(P, F.bx, F.bz, dA, 1); if (Q.length >= 6) Q = clipHalf(Q, F.bx, F.bz, dB, -1); if (Q.length < 6) continue;
    const slope = (rise * (z1 - z0)) / (dB - dA), l = Math.hypot(slope, 1), nx = (-F.bx * slope) / l, nz = (-F.bz * slope) / l, v0 = o.n;
    for (let j = 0; j < Q.length; j += 2) { const d = Q[j] * F.bx + Q[j + 1] * F.bz; o.v(Q[j], top + rise * (z0 + ((z1 - z0) * (d - dA)) / (dB - dA)), Q[j + 1], nx, 1 / l, nz, 0, SURF.SLOPE); }
    mesh(o, Q, [], v0);
  }
}

// The pitched roof over an outline: worked out once and kept on the building (kit.js hangs gutters and barge boards on it).
//   it.R = { Q: the edge of the eaves, r: ridges.js' answer, k: metres up for a metre in, y: height of the eaves, top: of the ridge }
export function pitch(it, top) {
  const d = it.d, P = it.P, n = P.length / 2, eave = []; for (let i = 0; i < n; i++) eave.push(it.side[i] === ROLE.PARTY ? 0 : d.eave);
  let Q = outset(P, eave); if (!Q) { Q = P; eave.fill(0); }
  const gab = d.gable === 1 ? () => true : d.gable === 0 ? (i) => it.side[i] === ROLE.PARTY : (i) => it.side[i] === ROLE.PARTY || (((i * 7 + Math.floor(it.seed * 64)) & 3) !== 0);
  const r = ridges(Q, gab); if (!r) return null;
  const k = Math.min(Math.tan((d.pitch * Math.PI) / 180), d.riseMax / Math.max(r.top, 0.1)), out = Math.max(...eave);
  return { Q, r, k, eave, y: top - out * k, top: top + (r.top - out) * k };
}

// how far the walls go down below a building's foot: the wider it is, the more the ground under it falls away
export const skirt = (reach) => clamp(reach * 0.13, 3, 13);

/* ------------------------------------------------------------------ one building */
export function emit(o, it) {
  const d = it.d, P = it.P, Hs = it.Hs, base = it.base > 0.5 ? it.base : 0, yB = base > 0 ? base : -skirt(it.reach || 0), top = base + d.wall, S = SURF;
  o.begin(lineOf(d, it.seed, it.score), base); { const a = Math.atan2(d.F.az, d.F.ax) / Math.PI; o.turn = (a - Math.floor(a)) * 255.9; }
  if (d.build) { d.build(o, it); return; }                         // (built whole: landmarks.js)
  const onX = (v) => Math.abs(Math.abs(v) - it.hx) < 0.05, onZ = (v) => Math.abs(Math.abs(v) - it.hz) < 0.05;
  // a wall along the cut at the square's edge is no wall: the building goes on in the next square
  const skip = it.cut ? (ax, az, bx, bz) => (onX(ax) && onX(bx) && ax * bx > 0) || (onZ(az) && onZ(bz) && az * bz > 0) : null;
  const bay = d.win === 0 && d.gnd === 0 ? 0 : d.bay, side = (i) => it.side?.[i] ?? 0, court = () => ROLE.COURT;
  // a wall built against a neighbour starts just under that neighbour's roof, and is not there at all where the neighbour is as tall
  const from = it.cover ? it.cover.map((c) => (base > 0 ? yB : c >= top - 0.05 ? top : Math.max(yB, Math.min(c - 3, top)))) : yB, W0 = { bay, skip, side };
  const yards = () => { for (const h of Hs) walls(o, h, yB, top, { bay, skip, side: court }); };
  let form = d.form; it.R = it.I = it.attic = null;
  if (form === 'ridge') { it.R = pitch(it, top); if (!it.R) { form = it.n > 4 ? 'inset' : 'flat'; if (!(d.ins > 0)) { d.ins = clamp(Math.min(it.F.s1 - it.F.s0, it.F.d1 - it.F.d0) * 0.28, 1.2, 3.2); d.rise = d.ins * Math.min(Math.tan((d.pitch * Math.PI) / 180) || 0.4, 1.2); } } }
  if (form === 'inset') { it.attic = attic(P, Hs, d.ins, d.set); if (it.attic) it.I = it.attic.I; else form = 'flat'; }
  it.form = form;
  if (form !== d.form && form === 'flat') o.cover(d.flatCover, 0);
  if (form === 'flat' && d.tiers) {
    // a tower that steps in as it rises
    let Q = P, y0 = from; it.top2 = null;
    for (const [f, back] of d.tiers) { const N = inset(P, back); if (!N) break; const y = base + Math.round((d.wall * f) / d.fl) * d.fl; walls(o, Q, y0, y, Q === P ? W0 : { bay }); deck(o, Q, [], y, S.FLAT); Q = N; y0 = y; it.top2 = N; }
    walls(o, Q, y0, top, Q === P ? W0 : { bay }); deck(o, Q, [], top, S.FLAT);
  } else if (form === 'flat') { walls(o, P, from, top, W0); yards(); deck(o, P, Hs, top, S.FLAT); }
  else if (form === 'canopy') { walls(o, P, top - 0.9, top, { surf: S.BLANK }); deck(o, P, Hs, top, S.FLAT); deck(o, P, Hs, top - 0.9, S.UNDER, true); }
  else if (form === 'ridge') {
    const R = it.R, n = P.length / 2;
    walls(o, P, from, top, W0);
    for (const i in R.r.gables) {
      // the wall goes on up to the ridge
      const g = R.r.gables[i], q = +i, j = (q + 1) % n, ax = P[q * 2], az = P[q * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), t = ((g[0] - ax) * dx + (g[1] - az) * dz) / (l * l), h = R.y + g[2] * R.k, m = side(q) * 8 + S.GABLE;
      if (it.cover && it.cover[q] > h) continue;
      const v0 = o.n; o.v(ax, top, az, dz / l, 0, -dx / l, 0, m); o.v(bx, top, bz, dz / l, 0, -dx / l, l, m); o.v(ax + dx * t, h, az + dz * t, dz / l, 0, -dx / l, l * t, m); o.tri(v0, v0 + 2, v0 + 1);
    }
    for (const f of R.r.faces) {
      if (!f) continue;
      const m = f.length / 3, ex = f[3] - f[0], ez = f[4] - f[1], l = Math.hypot(ex, ez) || 1, q = Math.hypot(1, R.k), nx = ((ez / l) * R.k) / q, nz = ((-ex / l) * R.k) / q, v0 = o.n, flat = [];
      for (let i = 0; i < m; i++) { o.v(f[i * 3], R.y + f[i * 3 + 2] * R.k, f[i * 3 + 1], nx, 1 / q, nz, 0, S.SLOPE); flat.push(f[i * 3], f[i * 3 + 1]); }
      mesh(o, flat, [], v0);
    }
  } else if (form === 'strip') {
    const F = d.F, hw = F.W / 2, roofY = (x, z) => top + d.rise * profAt(d.prof, (x * F.bx + z * F.bz - F.mid) / hw);
    walls(o, P, yB, roofY, { bay, skip, F, side, br: d.prof.slice(1, -1).map((p) => F.mid + p[0] * hw) });
    stripRoof(o, P, F, d.prof, d.rise, top);
  } else if (form === 'inset') {
    const A = it.attic, zinc = (f) => o.with((q) => { q.tone(1, d.deckC || d.roof); q.cover(d.flatCover, 0); }, f);
    walls(o, P, from, top, W0); yards(); band(o, A.Q, top, A.I, top + d.rise, S.SLOPE); A.hq.forEach((h, i) => band(o, h, top, A.hi[i], top + d.rise, S.SLOPE));
    zinc(() => { if (d.set) deck(o, P, Hs, top, S.FLAT); deck(o, A.I, A.hi, top + d.rise, S.FLAT); });
  } else if (form === 'cone' || form === 'dome') {
    let cx = 0, cz = 0, rad = 0; for (let i = 0; i < P.length; i += 2) { cx += P[i]; cz += P[i + 1]; } cx /= P.length / 2; cz /= P.length / 2;
    for (let i = 0; i < P.length; i += 2) rad += Math.hypot(P[i] - cx, P[i + 1] - cz) / (P.length / 2);
    const n = rad > 9 ? 28 : rad > 4 ? 20 : 14, prof = [[rad, yB], [rad, top - 0.01], [rad, top]];
    lathe(o, cx, cz, prof, n, S.SMOOTH);
    lathe(o, cx, cz, form === 'cone' ? [[rad, top], [0, top + d.rise]] : domeProf(rad, top, d.rise), n, S.SMOOTH);
    it.round = { cx, cz, rad };
  } else if (form === 'bowl') bowl(o, it, d, P, Hs, yB, top, base);
  if (it.cut) return;
  d.more?.(o, it, top, base);
}

// a stadium: an outer wall, stands sloping down in two tiers to the field, and the field itself (from the photograph)
function bowl(o, it, d, P, Hs, yB, top, base) {
  const S = SURF, low = base + 1.2, F = d.F;
  if (Hs.length) {
    walls(o, P, yB, top, { surf: S.WALL, bay: 5 }); for (const h of Hs) walls(o, h, yB, low, { surf: S.BLANK });
    const flat = P.slice(), holeAt = []; for (const h of Hs) { holeAt.push(flat.length / 2); for (let i = 0; i < h.length; i++) flat.push(h[i]); }
    const t = earcut(flat, holeAt), n0 = P.length / 2, pt = (i) => [flat[i * 2], i < n0 ? top : low, flat[i * 2 + 1]];
    for (let q = 0; q + 2 < t.length; q += 3) face(o, [pt(t[q]), pt(t[q + 1]), pt(t[q + 2])], S.SEATS);
    return;
  }
  const deep = clamp(F.W * 0.26, 6, 46), A = inset(P, deep * 0.52), B = A && inset(P, deep * 0.56), In = inset(P, deep), mid = base + d.wall * 0.42;
  walls(o, P, yB, top, { surf: S.WALL, bay: 5 });
  if (!In) { deck(o, P, [], top, S.FLAT); return; }
  if (A && B && d.wall > 14) { band(o, P, top, A, mid + 3, S.SEATS); walls(o, A.slice(), mid, mid + 3, { surf: S.BLANK }); band(o, B, mid, In, low, S.SEATS); } else band(o, P, top, In, low, S.SEATS);
  o.with((q) => q.cover(5, 1), () => deck(o, In, [], low, S.FLAT));
}
export const spotIn = (it) => { const P = it.P, Hs = it.Hs; return (x, z, m = 0) => inside(P, x, z) && !Hs.some((h) => inside(h, x, z)) && (!m || [[m, 0], [-m, 0], [0, m], [0, -m]].every(([u, v]) => inside(P, x + u, z + v) && !Hs.some((h) => inside(h, x + u, z + v)))); };
export { circle };
