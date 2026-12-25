// kit.js — the small parts on a building that are only worth drawing close by: parapets and copings, gutters and
// soffits, chimneys and their pots, dormers, balconies, awnings, name boards, cornices, air conditioners, roof plant,
// water tanks, solar panels. Runs in the map worker. Each is a box or a round post, drawn as copies of one shape
// (facade.js draws them): 24 bytes a piece, and pieces too small to see from where the camera is are left out.
//
// A piece: x, z in the square (4 cm), its height above the building's foot (2 cm), which way it is turned; its half
// sizes (5 mm) and the building's line in the style table (for the height of the ground); colour and kind; its tilt.
import { clamp, lerp, ih, rnd, inside, inset } from './plan.js?v=wf40';
import { ROLE, XZ, YU, FOOT, spotIn } from './solid.js?v=wf40';
import { C, ROOFS, WALLS, MAT, COVER } from './regions.js?v=wf40';
import { KIND, WIN, GND, groundK } from './shapes.js?v=wf40';

// what a piece is made of or does (facade.js draws each)
export const BIT = { PLAIN: 0, BRICK: 1, METAL: 2, GRILLE: 3, GLASS: 4, SOLAR: 5, RAIL: 6, PANE: 7, TILE: 8, CLOTH: 9, WOOD: 10, PLASTIC: 11, STONE: 12, POT: 13, SIGN: 14, LEAF: 15, PANEL: 16, WALLED: 17 };
// what shape: a box, or a round post; bits added to the kind. (A prism is a box drawn together to a ridge along its top.)
export const SHAPE = { PRISM: 32, CONE: 32 };
export const CELLS = 8;                        // a square's pieces are kept in this many parts each way

const pick = (list, r) => list[Math.min(Math.floor(r * list.length), list.length - 1)];
const GALV = C('#9a9e9f'), DARK = C('#3c3e40'), WHITE = C('#d2d1cb'), POT = C('#9a6248'), TIMBER = C('#7b6650'), LEAF = C('#5c6b45'), TANKS = ['#26282a', '#2d3f52', '#bfc0bb', '#3a3c3d', '#7d8a90'].map(C);

export class Bits {
  constructor(wx, wz) { this.wx = wx; this.wz = wz; this.cap = 4096; this.n = 0; this.a = new Int16Array(this.cap * 4); this.b = new Uint16Array(this.cap * 4); this.c = new Uint8Array(this.cap * 4); this.d = new Int8Array(this.cap * 4); this.size = new Float32Array(this.cap); this.bin = new Uint16Array(this.cap); this.sid = 0; this.max = 600000; }
  more() { const n = (this.cap *= 2), g = (A, k) => { const B = new A.constructor(n * k); B.set(A); return B; }; this.a = g(this.a, 4); this.b = g(this.b, 4); this.c = g(this.c, 4); this.d = g(this.d, 4); this.size = g(this.size, 1); this.bin = g(this.bin, 1); }
  // middle x, y, z; half sizes along (ax, az), up and across; ax, az the way it runs; tilt: how steeply its far side (to the left of the way it runs) is raised, radians
  put(round, x, y, z, hx, hy, hz, ax, az, col, kind, tilt = 0) {
    if (this.n >= this.max || !(hx > 0 && hy > 0 && hz > 0)) return; if (this.n >= this.cap) this.more();
    const i = this.n++, q = i * 4, t = Math.atan2(az, ax);
    this.a[q] = clamp(Math.round(x / XZ), -32767, 32767); this.a[q + 1] = clamp(Math.round((y + FOOT) / YU) - 32768, -32768, 32767); this.a[q + 2] = clamp(Math.round(z / XZ), -32767, 32767); this.a[q + 3] = Math.round((t / Math.PI) * 32767);
    this.b[q] = clamp(Math.round(hx * 200), 1, 65535); this.b[q + 1] = clamp(Math.round(hy * 200), 1, 65535); this.b[q + 2] = clamp(Math.round(hz * 200), 1, 65535); this.b[q + 3] = this.sid;
    for (let k = 0; k < 3; k++) this.c[q + k] = Math.round(Math.sqrt(clamp(col[k], 0, 1)) * 255); this.c[q + 3] = kind; this.d[q] = clamp(Math.round((tilt / (Math.PI / 2)) * 127), -127, 127); this.d[q + 1] = Math.floor(ih(i, this.sid) * 127);
    // how big it looks: its middle measure
    this.size[i] = 2 * (hx + hy + hz - Math.max(hx, hy, hz) - Math.min(hx, hy, hz));
    const cx = clamp(Math.floor((x / this.wx + 0.5) * CELLS), 0, CELLS - 1), cz = clamp(Math.floor((z / this.wz + 0.5) * CELLS), 0, CELLS - 1); this.bin[i] = (round ? CELLS * CELLS : 0) + cz * CELLS + cx;
  }
  box(...a) { this.put(0, ...a); }
  post(x, y, z, r, hy, col, kind) { this.put(1, x, y, z, r, hy, r, 1, 0, col, kind); }
  // sorted by part of the square and then by size, the largest first
  pack() {
    const n = this.n, id = new Uint32Array(n), S = this.size, B = this.bin, key = new Float64Array(n); for (let i = 0; i < n; i++) { id[i] = i; key[i] = B[i] * 1e6 - S[i]; } id.sort((p, q) => key[p] - key[q]);
    const a = new Int16Array(n * 4), b = new Uint16Array(n * 4), c = new Uint8Array(n * 4), d = new Int8Array(n * 4), size = new Float32Array(n), bins = [], boxes = []; let bx = null;
    for (let i = 0; i < n; i++) {
      const j = id[i] * 4, k = i * 4; for (let q = 0; q < 4; q++) { a[k + q] = this.a[j + q]; b[k + q] = this.b[j + q]; c[k + q] = this.c[j + q]; d[k + q] = this.d[j + q]; } size[i] = S[id[i]];
      const bin = B[id[i]], last = bins.length - 4; if (last < 0 || bins[last] !== bin) { bins.push(bin, i, 0, 0); boxes.push((bx = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); } bins[bins.length - 2]++;
      const x = a[k] * XZ, y = (a[k + 1] + 32768) * YU - FOOT, z = a[k + 2] * XZ, r = Math.max(b[k], b[k + 1], b[k + 2]) * 0.005; bx[0] = Math.min(bx[0], x - r); bx[1] = Math.min(bx[1], y - r); bx[2] = Math.min(bx[2], z - r); bx[3] = Math.max(bx[3], x + r); bx[4] = Math.max(bx[4], y + r); bx[5] = Math.max(bx[5], z + r);
    }
    return { a, b, c, d, size, bins: Int32Array.from(bins), boxes: Float32Array.from(boxes.flat()), n };
  }
}

/* ------------------------------------------------------------------ what one building carries */
export function trimmings(o, it, R) {
  const d = it.d, P = it.P, n = P.length / 2, F = it.F, s = it.seed, r = (i) => rnd(s, i + 300), h2 = (i, j) => ih(Math.floor(s * 1e6) + i * 131, j * 7 + 3), K = KIND, base = it.base > 0.5 ? it.base : 0, top = d.wall;
  const wallKind = d.mat === MAT.BRICK || d.mat === MAT.ROUGH ? BIT.BRICK : d.mat === MAT.STONE ? BIT.STONE : d.mat === MAT.METAL ? BIT.METAL : BIT.PLAIN, spot = spotIn(it), GH = d.fl * groundK(d.gnd), up = Math.max(0, Math.round((top - GH) / d.fl));
  // the walls: where each starts, the way it runs (the inside is to its left), its length, its bays
  const Ws = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], dx = P[j * 2] - ax, dz = P[j * 2 + 1] - az, l = Math.hypot(dx, dz); if (l < 0.05) continue; const role = it.side[i], nb = role === ROLE.PARTY || !d.bay || l < Math.min(d.bay * 0.6, 1.5) ? 0 : Math.max(1, Math.round(l / d.bay)); Ws.push({ i, ax, az, ex: dx / l, ez: dz / l, l, role, nb, w: nb ? l / nb : 0, near: it.cover ? it.cover[i] : -99 }); }
  // a piece on a wall: t along it, y up, `out` metres in front of its face
  const on = (W, t, y, out, hx, hy, hz, col, kind, tilt = 0) => o.box(W.ax + W.ex * t + W.ez * out, y, W.az + W.ez * t - W.ex * out, hx, hy, hz, W.ex, W.ez, col, kind, tilt);
  const street = (W) => W.role === ROLE.FRONT || W.role >= ROLE.MAIN || W.role === ROLE.ANY;
  const deckY = it.crownY ?? top;

  /* --- a flat roof: the edge, and what stands on it */
  if (it.form === 'flat' && it.kind !== K.CANOPY) {
    const par = d.par, th = par > 0.6 ? 0.28 : 0.2;
    if (par > 0.12) for (const W of Ws) {
      if (W.near > top + par * 0.6) continue;
      if (d.crenel) { for (let t = 0.8; t < W.l - 0.5; t += 2) on(W, t, top + 0.8, -0.35, 0.55, 0.8, 0.35, d.col, wallKind); on(W, W.l / 2, top + 0.2, -0.35, W.l / 2, 0.2, 0.35, d.col, wallKind); continue; }
      on(W, W.l / 2, top + par / 2 - 0.05, -th / 2, W.l / 2, par / 2 + 0.05, th / 2, d.mat === MAT.GLASS ? d.trim : d.col, d.mat === MAT.GLASS ? BIT.METAL : wallKind);
      on(W, W.l / 2, top + par + 0.03, -th / 2, W.l / 2 + 0.03, 0.035, th / 2 + 0.05, d.trim, BIT.PLAIN);
    }
    if (d.raw) {      // the next storey not built yet: stubs of columns with their iron
      for (const W of Ws) for (let t = 0.2; t < W.l; t += 3.4) { if (h2(W.i, t | 0) < 0.25) continue; const y = 0.45 + 0.5 * r(1); on(W, t, top + y, -0.2, 0.13, y, 0.13, WALLS.concrete[1], BIT.PLAIN); for (const [u, v] of [[-0.07, -0.07], [0.07, 0.07], [-0.07, 0.07]]) on(W, t + u, top + 2 * y + 0.35, -0.2 + v, 0.012, 0.35, 0.012, C('#6b4a3a'), BIT.METAL); }
    }
    const yaw = [F.ax, F.az], put = (x, z, y, hx, hy, hz, col, kind, tilt) => o.box(x, y, z, hx, hy, hz, yaw[0], yaw[1], col, kind, tilt), taken = [];
    const free = (x, z, m) => spot(x, z, m) && taken.every((q) => Math.hypot(q[0] - x, q[1] - z) > q[2] + m), at = (u, v) => [lerp(F.s0, F.s1, u) * F.ax + lerp(F.d0, F.d1, v) * F.bx, lerp(F.s0, F.s1, u) * F.az + lerp(F.d0, F.d1, v) * F.bz];
    const place = (k, m, f) => { for (let q = 0; q < 6; q++) { const [x, z] = at(0.08 + 0.84 * r(k + q * 2), 0.08 + 0.84 * r(k + q * 2 + 1)); if (free(x, z, m)) { taken.push([x, z, m]); f(x, z); return true; } } return false; };
    if (!(d.crown > 0) && it.a > 40) {
      // the head of the stairs or the lift
      for (let q = 0; q < d.shaft + (it.a > 1800 ? 1 : 0); q++) place(10 + q * 20, 1.9, (x, z) => { const hx = lerp(1.3, 2.3, r(31 + q)), hz = lerp(1.2, 1.7, r(32 + q)); put(x, z, deckY + 1.3, hx, 1.3, hz, d.mat === MAT.GLASS ? d.trim : d.col, wallKind); put(x, z, deckY + 2.64, hx + 0.12, 0.06, hz + 0.12, d.trim, BIT.PLAIN); put(x - F.bx * hz, z - F.bz * hz, deckY + 1.0, 0.45, 1.0, 0.03, DARK, BIT.METAL); });
      // air handlers, in rows on a big roof
      if (d.plant > 3) {
        const cols = Math.min(Math.ceil(F.L / 11), 14), rows = Math.min(Math.ceil(F.W / 14), 8); let left = d.plant * 2;
        for (let v = 0; v < rows; v++) for (let u = 0; u < cols; u++) { if (h2(u, v + 50) > 0.55 || left <= 0) continue; const [x, z] = at((u + 0.5 + 0.2 * (h2(u, v) - 0.5)) / cols, (v + 0.5) / rows), hx = lerp(0.7, 2.2, h2(u, v + 9)), hz = lerp(0.6, 1.2, h2(u + 7, v)); if (!free(x, z, hx + 0.6)) continue; taken.push([x, z, hx]); left--; put(x, z, deckY + 0.8, hx, 0.65, hz, h2(u, v + 70) < 0.7 ? GALV : WHITE, BIT.GRILLE); if (h2(u, v + 90) < 0.35) put(x + F.ax * (hx + 1.4), z + F.az * (hx + 1.4), deckY + 0.55, 1.4, 0.28, 0.3, GALV, BIT.METAL); }
      } else for (let q = 0; q < d.plant; q++) place(50 + q * 20, 1.1, (x, z) => put(x, z, deckY + 0.6, lerp(0.45, 1.1, r(70 + q)), lerp(0.4, 0.65, r(71 + q)), lerp(0.4, 0.7, r(72 + q)), GALV, BIT.GRILLE));
      for (let q = 0; q < Math.min(2 + it.a / 180, 10); q++) place(120 + q * 14, 0.35, (x, z) => o.post(x, deckY + 0.35, z, lerp(0.06, 0.16, r(121 + q)), 0.35, r(122 + q) < 0.5 ? GALV : WHITE, BIT.METAL));
      if (d.tank === 1) for (let q = 0; q < Math.min(1 + Math.floor(it.a / 160), 5); q++) place(300 + q * 14, 0.8, (x, z) => { const rad = lerp(0.45, 0.65, r(301 + q)), c = pick(TANKS, r(302 + q)), hs = r(303 + q) < 0.4 ? 0.9 : 0.1; put(x, z, deckY + hs / 2, rad, hs / 2, rad, WALLS.concrete[0], BIT.PLAIN); o.post(x, deckY + hs + 0.6, z, rad, 0.6, c, BIT.PLASTIC); o.post(x, deckY + hs + 1.28, z, rad * 0.98, 0.1, c, BIT.PLASTIC + SHAPE.CONE); });
      // New York's timber tanks
      if (R.timber && it.pull > 0.35 && d.mat !== MAT.GLASS && top > 22 && top < 130 && r(5) < 0.5) place(400, 2.3, (x, z) => { const y0 = deckY + 3.4; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(x + u * 1.1, z + v * 1.1, deckY + 1.7, 0.09, 1.7, 0.09, DARK, BIT.METAL); put(x, z, y0, 1.5, 0.12, 1.5, DARK, BIT.METAL); o.post(x, y0 + 2.0, z, 1.75, 1.9, TIMBER, BIT.WOOD); o.post(x, y0 + 4.6, z, 1.9, 0.75, DARK, BIT.METAL + SHAPE.CONE); });
      if (d.sun === 1) for (let q = 0; q < Math.min(1 + Math.floor(it.a / 110), 4); q++) place(500 + q * 14, 1.1, (x, z) => { const S = it.gy > 8192 * 4096 ? 1 : -1; o.box(x, deckY + 0.75, z, 0.95, 0.03, 0.95, S, 0, DARK, BIT.SOLAR, 0.62); o.box(x, deckY + 1.5, z - S * 0.95, 0.8, 0.24, 0.24, 1, 0, WHITE, BIT.PLASTIC); o.box(x, deckY + 0.7, z - S * 0.85, 0.7, 0.7, 0.03, 1, 0, GALV, BIT.METAL); });
      if (d.dish) for (let q = 0; q < d.dish * 2; q++) place(560 + q * 14, 0.6, (x, z) => { o.post(x, deckY + 0.45, z, 0.025, 0.45, GALV, BIT.METAL); o.put(1, x, deckY + 1.0, z, 0.42, 0.03, 0.42, 0.7, 0.7, WHITE, BIT.PLASTIC, 0.9); });
      // skylights on a shed or a hall
      if ((it.kind === K.WAREHOUSE || it.kind === K.BIGBOX || it.kind === K.SCHOOL) && it.a > 700) { const cols = Math.min(Math.floor(F.L / 9), 20), rows = Math.min(Math.floor(F.W / 11), 10); if (r(6) < 0.6) for (let v = 0; v < rows; v++) for (let u = 0; u < cols; u++) { const [x, z] = at((u + 0.5) / cols, (v + 0.2) / rows); if (free(x, z, 1.4)) put(x, z, deckY + 0.18, 1.1, 0.18, 0.6, WHITE, BIT.GLASS); } }
    }
  }
  /* --- a pitched roof: its edges, chimneys, dormers, panels */
  if (it.form === 'ridge' && it.R) {
    const Rf = it.R, Q = Rf.Q, m = Q.length / 2, k = Rf.k, tilt = Math.atan(k), roofAt = (x, z) => { let y = -1; for (const f of Rf.r.faces) { if (!f) continue; const flat = []; for (let q = 0; q < f.length; q += 3) flat.push(f[q], f[q + 1]); if (!inside(flat, x, z)) continue; const ex = f[3] - f[0], ez = f[4] - f[1], l = Math.hypot(ex, ez) || 1; y = Math.max(y, Rf.y + ((x - f[0]) * -ez + (z - f[1]) * ex) / l * k); } return y; };
    const metal = d.cover === COVER.SEAM || d.cover === COVER.IRON;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, ax = Q[i * 2], az = Q[i * 2 + 1], dx = Q[j * 2] - ax, dz = Q[j * 2 + 1] - az, l = Math.hypot(dx, dz); if (l < 0.3) continue;
      const ex = dx / l, ez = dz / l, e = Rf.eave[i], g = Rf.r.gables[i], cut = it.cover && it.cover[i] > Rf.y;
      if (!g) {
        if (cut) continue; const E = Math.max(e, 0.1);
        // the board under the eaves, the gutter in front of it, a pipe down at one end
        o.box(ax + ex * l / 2 - ez * E / 2, Rf.y - 0.05, az + ez * l / 2 + ex * E / 2, l / 2, 0.05, E / 2 + 0.02, ex, ez, d.trim, BIT.PLAIN);
        if (it.kind !== K.SHED) { o.box(ax + ex * l / 2 + ez * 0.06, Rf.y - 0.02, az + ez * l / 2 - ex * 0.06, l / 2, 0.065, 0.065, ex, ez, h2(i, 1) < 0.5 ? d.trim : GALV, BIT.METAL); if (l > 4) { const t = h2(0, 4) < 0.5 ? 0.25 : l - 0.25; o.box(ax + ex * t - ez * (E - 0.05), Rf.y / 2, az + ez * t + ex * (E - 0.05), 0.045, Rf.y / 2, 0.045, ex, ez, d.trim, BIT.METAL); } }
      } else {
        // boards up both sides of a gable, as wide as the roof hangs over it
        const t = clamp(((g[0] - ax) * ex + (g[1] - az) * ez), 0.2, l - 0.2), rise = g[2] * k, w = Math.max(e, 0.08);
        for (const [a, b] of [[0, t], [l, t]]) { const run = Math.abs(b - a), len = Math.hypot(run, rise), c = (a + b) / 2, sg = Math.sign(b - a); if (cut || len < 0.4) continue; o.box(ax + ex * c - ez * (w / 2 - 0.03), Rf.y + rise / 2 - 0.09, az + ez * c + ex * (w / 2 - 0.03), w / 2 + 0.02, 0.09, len / 2, ez * sg, -ex * sg, d.trim, BIT.PLAIN, Math.atan2(rise, run)); }
      }
    }
    const brick = d.mat === MAT.BRICK ? d.col : pick(R.house.some((q) => q[0] === MAT.BRICK) ? R.house.find((q) => q[0] === MAT.BRICK)[1] : WALLS.brickNL, r(20));
    const stack = (x, z, ax, az, hx, hz, over) => { const y = roofAt(x, z); if (y < 0) return; const y1 = Math.max(Rf.top + over, y + 0.9), y0 = y - 1.2; o.box(x, (y0 + y1) / 2, z, hx, (y1 - y0) / 2, hz, ax, az, brick, d.mat === MAT.STUCCO && r(21) < 0.5 ? BIT.PLAIN : BIT.BRICK); o.box(x, y1 + 0.05, z, hx + 0.06, 0.06, hz + 0.06, ax, az, WALLS.concrete[0], BIT.PLAIN); const np = Math.max(1, Math.round(hx / 0.22)); for (let q = 0; q < np; q++) { const t = ((q + 0.5) / np - 0.5) * 2 * hx * 0.86; o.post(x + ax * t, y1 + 0.28, z + az * t, 0.1, 0.2, POT, BIT.POT); } };
    if (d.chim) {
      const Pw = Ws.filter((W) => W.role === ROLE.PARTY && W.l > 4);
      if (Pw.length) for (const W of Pw.slice(0, 2)) { if (h2(W.i, 9) < 0.35) continue; const t = W.l * 0.5 + 0.6; stack(W.ax + W.ex * t - W.ez * 0.4, W.az + W.ez * t + W.ex * 0.4, W.ex, W.ez, lerp(0.45, 0.9, r(22)), 0.3, 0.9); }
      else for (let q = 0; q < d.chim; q++) { const u = lerp(F.s0, F.s1, q ? 0.78 : lerp(0.18, 0.6, r(23))), v = F.mid + (r(24 + q) - 0.5) * F.W * 0.24, x = u * F.ax + v * F.bx, z = u * F.az + v * F.bz; if (spot(x, z, 0.5)) stack(x, z, F.ax, F.az, 0.42, 0.3, 0.75); }
    }
    // the slopes, the widest first
    const big = []; for (const f of Rf.r.faces) { if (!f) continue; const ex = f[3] - f[0], ez = f[4] - f[1], l = Math.hypot(ex, ez); let deep = 0; for (let q = 2; q < f.length; q += 3) deep = Math.max(deep, f[q]); if (l > 4.5 && deep > 2.2) big.push({ ax: f[0], az: f[1], ex: ex / l, ez: ez / l, l, deep }); } big.sort((p, q) => q.l - p.l);
    const slope = (f, t, u, over, hx, hy, hz, col, kind, tl) => o.box(f.ax + f.ex * t - f.ez * u, Rf.y + u * k + over, f.az + f.ez * t + f.ex * u, hx, hy, hz, f.ex, f.ez, col, kind, tl);
    // (only on a steep roof: on a shallow one a dormer would run back for metres)
    if (d.dorm && k > 0.52 && big.length) for (const f of big.slice(0, d.dorm === 1 ? 2 : 4)) {
      const nd = Math.min(Math.floor((f.l - 2.4) / 3.2), 8), hw = lerp(0.55, 0.85, r(26)), dh = 1.35, u0 = lerp(0.9, 1.3, r(27)); if (nd < 1 || f.deep < u0 + dh / k + 0.4) continue;
      for (let q = 0; q < nd; q++) { const t = f.l * (q + 1) / (nd + 1), deep = Math.min(dh / k + 0.3, f.deep - u0) / 2; slope(f, t, u0 + deep, -deep * k + dh / 2, hw, dh / 2, deep, d.mat === MAT.BRICK ? d.trim : d.col, BIT.PANE, 0); o.box(f.ax + f.ex * t - f.ez * (u0 + deep - 0.1), Rf.y + u0 * k + dh + 0.24, f.az + f.ez * t + f.ex * (u0 + deep - 0.1), deep + 0.2, 0.26, hw + 0.16, -f.ez, f.ex, d.roof, BIT.TILE + SHAPE.PRISM); }
    }
    if (d.sun === 2 && big.length && !(d.dorm && k > 0.52)) {
      // solar panels on the slope nearest the midday sun
      const S = it.gy > 8192 * 4096 ? -1 : 1, f = big.slice().sort((p, q) => S * (-q.ex + p.ex))[0], nx = Math.min(Math.floor((f.l * 0.7) / 1.05), 9), ny = Math.min(Math.floor(((f.deep - 0.9) / Math.cos(tilt)) / 1.72), 2); if (nx > 1 && ny > 0) slope(f, f.l / 2, 0.5 + ny * 0.86 * Math.cos(tilt), 0.12, nx * 0.525, 0.02, ny * 0.86, DARK, BIT.SOLAR, tilt);
    } else if (big.length && r(28) < 0.16 && !metal) for (let q = 0; q < 2; q++) { const f = big[0], t = f.l * (0.3 + 0.4 * q); slope(f, t, Math.min(f.deep * 0.5, 2.4), 0.05, 0.4, 0.06, 0.55, DARK, BIT.GLASS, tilt); }
    if (d.dish && Ws.length) { const W = Ws[Math.floor(r(29) * Ws.length)]; if (W.l > 2) { on(W, W.l * 0.8, top - 0.6, 0.35, 0.3, 0.3, 0.03, GALV, BIT.PLASTIC, 0.35); on(W, W.l * 0.8, top - 0.7, 0.18, 0.02, 0.02, 0.18, GALV, BIT.METAL); } }
  }
  /* --- a steep attic behind the cornice, with a window over each bay and the tall chimneys of a town block */
  if (it.form === 'inset' && d.set) {
    // a palace: gabled dormers of stone along the foot of its roof, broad chimneys along the top of it, a balustrade
    const run = (Q, least) => { const L = []; for (let i = 0; i < Q.length; i += 2) { const j = (i + 2) % Q.length, dx = Q[j] - Q[i], dz = Q[j + 1] - Q[i + 1], l = Math.hypot(dx, dz); if (l > least) L.push({ ax: Q[i], az: Q[i + 1], ex: dx / l, ez: dz / l, l, i }); } return L; }, A = it.attic, stone = d.col.map((v) => v * 0.95);
    for (const Q of [A.Q, ...A.hq]) for (const W of run(Q, 5)) { const nb = Math.max(1, Math.round((W.l - 2) / 6.2)), w = (W.l - 2) / nb; for (let b = 0; b < Math.min(nb, 60); b++) { const t = 1 + (b + 0.5) * w, z = -0.2 - A.d * 0.26; on(W, t, top + 1.25, z, 0.78, 1.3, A.d * 0.26, stone, BIT.PANE); o.box(W.ax + W.ex * t + W.ez * z, top + 2.9, W.az + W.ez * t - W.ex * z, A.d * 0.27, 0.36, 0.95, -W.ez, W.ex, stone, BIT.STONE + SHAPE.PRISM); } }
    for (const W of run(A.I, 11)) for (let t = 5.5; t < W.l - 3; t += 21) { on(W, t, top + d.rise + 1.0, -1.1, 1.35, 1.5, 0.5, stone, BIT.STONE); on(W, t, top + d.rise + 2.55, -1.1, 1.5, 0.09, 0.62, d.trim, BIT.STONE); for (let q = -2; q <= 2; q++) o.post(W.ax + W.ex * (t + q * 0.5) - W.ez * 1.1, top + d.rise + 2.85, W.az + W.ez * (t + q * 0.5) + W.ex * 1.1, 0.11, 0.24, POT, BIT.POT); }
    for (const W of Ws) if (W.l > 1.5 && W.role !== ROLE.PARTY) { on(W, W.l / 2, top + 0.12, -0.22, W.l / 2, 0.12, 0.2, d.trim, BIT.STONE); on(W, W.l / 2, top + 0.86, -0.22, W.l / 2, 0.07, 0.19, d.trim, BIT.STONE); if (W.l < 90) for (let t = 0.3; t < W.l; t += 0.42) on(W, t, top + 0.5, -0.22, 0.09, 0.3, 0.09, d.trim, BIT.STONE); }
  } else if (it.form === 'inset' && it.I) {
    if (d.dorm === 2) for (const W of Ws) { if (W.role === ROLE.PARTY || W.nb < 1) continue; for (let b = 0; b < Math.min(W.nb, 40); b++) { const t = (b + 0.5) * W.w; on(W, t, top + 1.0, -0.28 - d.ins * 0.45, Math.min(0.62, W.w * 0.3), 0.95, d.ins * 0.45, WALLS.paris[1], BIT.PANE); on(W, t, top + 2.0, -0.2 - d.ins * 0.45, Math.min(0.7, W.w * 0.34), 0.07, d.ins * 0.47, d.roof, BIT.METAL); } }
    if (d.chim) { const Pw = Ws.filter((W) => W.role === ROLE.PARTY && W.l > 5); for (const W of (Pw.length ? Pw : Ws.filter((W) => W.l > 7)).slice(0, 4)) for (const f of W.l > 11 ? [0.3, 0.68] : [0.5]) { if (h2(W.i, f * 10) < 0.2) continue; const hl = lerp(0.8, 1.7, h2(W.i, 3)), y1 = d.rise + lerp(1.1, 2.0, h2(W.i, 5)), x = W.l * f; on(W, x, top + y1 / 2, -0.32, hl, y1 / 2, 0.26, r(30) < 0.78 ? WALLS.paris[Math.floor(r(32) * 4)].map((v) => v * 0.8) : brickOf(R, r(31)), r(30) < 0.78 ? BIT.PLAIN : BIT.BRICK); for (let q = 0; q < Math.round(hl * 2 / 0.32); q++) { const t = x - hl + 0.16 + q * 0.32; o.post(W.ax + W.ex * t - W.ez * 0.32, top + y1 + 0.2, W.az + W.ez * t + W.ex * 0.32, 0.09, 0.2, POT, BIT.POT); } } }
  }
  /* --- on the walls */
  if (d.cornice && base === 0) for (const W of Ws) { if (!(street(W) || (d.cornice === 2 && W.role !== ROLE.PARTY)) || W.l < 2) continue; const b = d.cornice === 2 ? 0.55 : it.kind === K.HOUSE || it.kind === K.TERRACE ? 0.14 : 0.32, y = it.form === 'flat' && d.par > 0 ? top - 0.1 : top - 0.04; on(W, W.l / 2, y - 0.08, b / 2, W.l / 2 + 0.05, 0.09, b / 2, d.trim, BIT.STONE); if (b > 0.2) { on(W, W.l / 2, y - 0.28, b * 0.32, W.l / 2 + 0.02, 0.12, b * 0.32, d.trim, BIT.STONE); if (W.l < 60) for (let t = 0.4; t < W.l - 0.2; t += 0.85) on(W, t, y - 0.27, b * 0.38, 0.09, 0.11, b * 0.38, d.trim, BIT.STONE); } }
  if (d.bal && up > 0) {
    let left = 260; const glass = r(40) < 0.3, solid = r(41) < 0.35, rc = r(42) < 0.6 ? DARK : d.trim;
    for (const W of Ws) {
      if (W.role === ROLE.PARTY || W.nb < 1 || W.l < 3) continue; if (W.role === ROLE.SIDE && h2(W.i, 20) < 0.6) continue;
      const D = d.bal === 2 ? lerp(0.55, 0.85, r(43)) : lerp(0.3, 0.5, r(43)), long = d.bal === 2 && r(44) < 0.3;
      if (d.win === WIN.DOORS && R.mans > 0.5) {
        // Paris: a balcony along the whole front at the second and the last floor
        if (street(W)) for (const f of new Set([1, up - 1])) { if (f < 0 || f >= up) continue; const y = GH + f * d.fl; on(W, W.l / 2, y - 0.02, 0.36, W.l / 2 - 0.05, 0.09, 0.36, d.trim, BIT.STONE); on(W, W.l / 2, y + 0.55, 0.36, W.l / 2 - 0.08, 0.5, 0.34, DARK, BIT.RAIL); }
        continue;
      }
      for (let b = 0; b < W.nb && left > 0; b++) {
        if (!long && h2(b >> 1, W.i + 30) < (d.bal === 2 ? 0.42 : 0.6)) continue; const t = (b + 0.5) * W.w, hx = long ? W.w * 0.5 : W.w * 0.44;
        for (let f = 0; f < up && left > 0; f++) { const y = GH + f * d.fl; left--; on(W, t, y - 0.02, D, hx, 0.08, D, d.bal === 2 ? d.trim : d.col, BIT.PLAIN); on(W, t, y + 0.56, D, hx - 0.03, 0.5, D - 0.03, solid ? d.col : glass ? GALV : rc, solid ? BIT.WALLED : glass ? BIT.PANEL : BIT.RAIL); }
      }
    }
  }
  if (d.ac && up + 1 > 0) { let left = 60; for (const W of Ws) { if (W.role === ROLE.PARTY || W.nb < 1) continue; for (let b = 0; b < W.nb && left > 0; b++) for (let f = 0; f <= up && left > 0; f++) { if (h2(b + W.i * 41, f + 60) > (street(W) ? 0.22 : 0.45)) continue; const y = f ? GH + (f - 1) * d.fl : 0; if (!f && d.gnd === GND.SHOP) continue; left--; on(W, (b + 0.5 + d.ww * 0.5 + 0.12) * W.w - 0.1, y + d.fl * (d.sill + 0.02), 0.2, 0.4, 0.28, 0.16, WHITE, BIT.GRILLE); } } }
  if (d.gnd === GND.SHOP && base === 0) for (const W of Ws) {
    if (!street(W) || W.nb < 1) continue; const y = GH * 0.80; on(W, W.l / 2, y, 0.07, W.l / 2 - 0.12, GH * 0.085, 0.07, d.accent, BIT.SIGN); on(W, W.l / 2, y + GH * 0.1, 0.12, W.l / 2 - 0.05, 0.05, 0.12, d.trim, BIT.PLAIN);
    for (let b = 0; b < W.nb; b += 2) if (d.awn ? h2(b, 81) < 0.75 : h2(b, 81) < 0.12) { const w = Math.min(2, W.nb - b) * W.w; on(W, b * W.w + w / 2, GH * 0.66, 0.62, w / 2 - 0.12, 0.02, 0.68, h2(b, 82) < 0.7 ? d.accent : pick(WALLS.latin, h2(b, 83)), BIT.CLOTH, 0.42); }
  }
  // the front door's roof and step
  const M = Ws.find((W) => W.role >= ROLE.MAIN);
  if (M && base === 0 && (it.kind === K.HOUSE || it.kind === K.TERRACE) && M.nb > 0) {
    const t = M.w * 0.5; on(M, t, 0.0, 0.45, Math.min(M.w * 0.42, 0.9), 0.14, 0.45, WALLS.concrete[2], BIT.PLAIN);
    if (d.porch) { const w = Math.min(M.w * 0.5, 1.5); on(M, t + 0.2, 2.55, 0.75, w, 0.06, 0.85, d.roof, BIT.TILE, 0.32); for (const u of [-w + 0.12, w - 0.12]) on(M, t + 0.2 + u, 1.12, 1.36, 0.06, 1.12, 0.06, d.trim, BIT.WOOD); } else if (r(45) < 0.4) on(M, t, 2.42, 0.35, 0.65, 0.05, 0.36, d.trim, BIT.PLAIN, 0.12);
  }
  // floodlights over a stadium
  if (d.masts && it.a > 6000) for (const [u, v] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]]) { const x = lerp(F.s0, F.s1, u) * F.ax + lerp(F.d0, F.d1, v) * F.bx, z = lerp(F.s0, F.s1, u) * F.az + lerp(F.d0, F.d1, v) * F.bz, y = Math.max(top * 1.5, 26); o.box(x, y / 2, z, 0.35, y / 2, 0.35, 1, 0, GALV, BIT.METAL); o.box(x, y + 1.6, z, 2.6, 1.8, 0.25, F.ax, F.az, DARK, BIT.GRILLE); }
}
const brickOf = (R, r) => pick(R.house.concat(R.town).find((q) => q[0] === MAT.BRICK)?.[1] || WALLS.brickNL, r);
