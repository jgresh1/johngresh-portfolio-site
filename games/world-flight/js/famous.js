// famous.js — the landmarks that need more than a few blocks: towers with a shape of their own, statues, the opera
// house in Sydney. Each is a function (o: where the triangles go, it: the item with its middle cx, cz; m: its line in
// landmarks.js; least: how small a building the square still has, which says how far off it is) and builds upwards from the foot of the building,
// in metres. Heights and widths are the published ones where they are known; what lies between them is made to look
// right from the air, it is not a survey.
import { clipHalf, clamp } from './plan.js?v=wf23';
import { deck, prism, walls, lathe, cone, SURF as S } from './solid.js?v=wf23';
import { C, MAT, COVER } from './regions.js?v=wf23';
import { bar, away, skin, sideOf, along, paint, clad, ring, cross, unit, minus, mix3, FLUSH, FINS, PLAIN } from './blocks.js?v=wf23';

const CURTAIN = 3, STRIPS = 9, PI = Math.PI, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------------ One World Trade Center */
// A square block; from its top edge the four corners are cut back all the way up, which leaves eight tall triangles:
// the floor plan turns from a square to an eight-sided one half way up and to a square standing on its corner at the top.
export function freedom(o, it, m, least) {
  const B = ring(it, m.turn, 30.9), T = ring(it, m.turn + PI / 4, 22.1), y0 = 56.4, y1 = 417, glass = { win: CURTAIN, mat: MAT.GLASS, fl: 4.1, top: y1, seed: FLUSH, col: '#7f9fb8', trim: '#8d979e', lit: 0.35, warm: 0.3, roof: '#5d6265' }, bay = 1.52, n = 40, c = [it.cx, 200, it.cz], at = (P, i, y) => [P[(i & 3) * 2], y, P[(i & 3) * 2 + 1]];
  clad(o, { ...glass, top: y0, fl: 4.7, seed: FINS, col: '#a9b9bd', trim: '#c3c9cb', lit: 0.6, gnd: 2 }, () => walls(o, B, -5, y0, { bay }));
  clad(o, { ...glass, cover: COVER.MEMBRANE }, () => {
    for (let i = 0; i < 4; i++) {
      // T[i] stands over the middle of the side from B[i - 1] to B[i]
      const a = at(B, i + 3, y0), b = at(B, i, y0), t = at(T, i, y1), u = at(T, i + 1, y1);
      away(o, [a, b, t], S.WALL, c, [0, n, n / 2], bay); away(o, [b, u, t], S.WALL, c, [n / 2, n, 0], bay);
    }
    deck(o, ring(it, m.turn + PI / 4, 21.6), [], 412, S.FLAT);
  });
  const N = least >= 26 ? 14 : 40;
  // the ring for the aerials stands on struts over the roof, and the mast is held in the middle of it
  paint(o, C('#8f9499'), () => {
    for (const y of least >= 26 ? [420] : [418.5, 423.5, 428.5]) lathe(o, it.cx, it.cz, [[16.4, y], [19.6, y], [19.6, y + 1.5], [16.4, y + 1.5], [16.4, y]], N);
    if (least < 13) { for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2, p = [it.cx + Math.cos(a) * 18.8, 0, it.cz + Math.sin(a) * 18.8]; bar(o, [p[0], 412, p[2]], [p[0], 432, p[2]], 0.34); bar(o, [p[0], 429, p[2]], [it.cx + Math.cos(a) * 1.6, 440, it.cz + Math.sin(a) * 1.6], 0.14); } }
  });
  paint(o, C('#d4d8da'), () => { lathe(o, it.cx, it.cz, [[4.2, 412], [4.2, 430], [2.6, 432], [2.4, 456], [2.75, 456.3], [2.75, 457.6], [2.2, 458], [2.05, 480], [2.4, 480.3], [2.4, 481.6], [1.8, 482], [1.65, 503], [2, 503.3], [2, 504.4], [1.35, 504.8], [1.1, 524], [0.7, 534], [0.9, 535], [0.9, 541.3], [0.2, 541.6], [0.08, 546.2]], least >= 26 ? 6 : 12); });
}

/* ------------------------------------------------------------------ the tops of the two old ones in New York */
// (the Empire State Building below 330 m is the map's own)
export function mast(o, it, m, least) {
  const t = m.turn, steel = '#b3b7b8', stone = C(m.stone), N = least >= 26 ? 10 : 24, box = (u, v, h, k) => { const c = Math.cos(t), s = Math.sin(t); return [[-h, -k], [h, -k], [h, k], [-h, k]].flatMap(([p, q]) => [it.cx + (u + p) * c - (v + q) * s, it.cz + (u + p) * s + (v + q) * c]); };
  paint(o, stone, () => { prism(o, box(0, 0, 9.4, 7.6), 329, 334, S.BLANK, S.FLAT); prism(o, box(0, 0, 7.6, 6.6), 334, 338, S.BLANK, S.FLAT); }, COVER.STONE);
  // the mast the airships were to tie up at: glass up the middle of each side, four wings of bright metal stepping up to it
  clad(o, { win: STRIPS, mat: MAT.METAL, fl: 3.6, top: 366, seed: PLAIN, col: '#b9bdbe', accent: '#8e9294', trim: steel, ww: 0.62, wh: 0.66, sill: 0.17, lit: 0.95, warm: 0.75, roof: steel, cover: COVER.SEAM }, () => prism(o, box(0, 0, 4.7, 4.7), 337, 364, S.WALL, S.FLAT, 1.9));
  paint(o, C(steel), () => {
    if (least < 26) for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const [r, y] of [[6.3, 345], [5.8, 351], [5.4, 357], [5.0, 363]]) prism(o, box(u * (r - 0.9), v * (r - 0.9), 0.95, 0.95), 336, y, S.BLANK, S.FLAT);
    lathe(o, it.cx, it.cz, [[5.3, 362.6], [5.7, 363.4], [5.7, 364.8], [5.1, 365.2]], N); lathe(o, it.cx, it.cz, [[5.1, 370.6], [5.6, 371], [5.6, 372.2], [5.0, 372.6], [4.8, 374], [4.2, 376.2], [3.2, 378.4], [2.2, 379.9], [2.0, 380.1], [1.9, 382.6], [1.4, 383]], N);
    lathe(o, it.cx, it.cz, [[1.5, 383], [1.4, 393], [1.9, 393.3], [1.9, 394], [1.2, 394.4], [1.1, 408], [1.6, 408.3], [1.6, 409], [0.9, 409.4], [0.8, 421], [1.1, 421.3], [1.1, 422], [0.55, 422.4], [0.4, 433], [0.12, 443.2]], 10);
    if (least < 13) for (let y = 384; y < 420; y += 3) for (const a of [0, PI / 2]) { const r = 2.6 - (y - 384) * 0.03, c = Math.cos(a + t), s = Math.sin(a + t); bar(o, [it.cx - c * r, y, it.cz - s * r], [it.cx + c * r, y, it.cz + s * r], 0.16); }
  });
  paint(o, C('#39424a'), () => lathe(o, it.cx, it.cz, [[4.95, 365.1], [4.95, 370.7]], N));
}
// The Chrysler Building's crown: seven arches on each side, one behind and above the other, every one a pair of vaults that cross
export function crown(o, it, m, least) {
  const t = m.turn, steel = C('#bcc2c5'), c = Math.cos(t), s = Math.sin(t), P = (u, v, y) => [it.cx + u * c - v * s, y, it.cz + u * s + v * c], N = least >= 13 ? 6 : 14, T = [[11, 235], [9.75, 242.5], [8.4, 249.5], [6.8, 256], [5.1, 262], [3.8, 267.4], [2.6, 272.6]];
  const arch = (k, a, r = 1) => { const [d, top] = T[k], H = d * 1.62; return [Math.cos(a) * d * r, top - H + Math.sin(a) ** 0.92 * H * r]; };
  clad(o, { win: STRIPS, mat: MAT.BRICK, fl: 3.6, top: 219, seed: PLAIN, col: '#c4c2bb', accent: '#54575a', trim: '#c9cccd', ww: 0.5, wh: 0.55, sill: 0.22, lit: 0.3, warm: 0.7, roof: '#7b7f82', cover: COVER.MEMBRANE }, () => prism(o, ring(it, t, 11), 198.6, 217.4, S.WALL, S.FLAT, 2.2));
  paint(o, steel, () => {
    for (let k = 0; k < 7; k++) {
      const d = T[k][0], A = []; for (let i = 0; i <= N; i++) A.push(arch(k, (i / N) * PI));
      for (const swap of [0, 1]) {
        const at = (u, y, v) => (swap ? P(v, u, y) : P(u, v, y)); skin(o, [-d, d].map((v) => A.map(([u, y]) => at(u, y, v))), P(0, 0, T[k][1] - d * 1.6));
        for (const e of [-1, 1]) for (let i = 0; i < N; i++) { const base = T[k][1] - d * 1.62; away(o, [at(A[i][0], A[i][1], d * e), at(A[i + 1][0], A[i + 1][1], d * e), at(0, base, d * e)], S.BLANK, P(0, 0, base)); }
      }
    }
    lathe(o, it.cx, it.cz, [[2.3, 270], [1.5, 275], [1.05, 281], [0.7, 290], [0.42, 300], [0.12, 318.9]], 8);
    // the eagles at the corners, looking out over the street
    if (least < 13) for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { bar(o, P(u * 10.2, v * 10.2, 216.6), P(u * 12.6, v * 12.6, 217.1), 1.1); bar(o, P(u * 12.4, v * 12.4, 217.2), P(u * 13.4, v * 13.4, 216.8), 0.7); }
  });
  // the windows between one arch and the next, three-cornered, dark by day and lit at night
  if (least < 26) o.with((q) => { q.tone(0, C('#1d2226')); q.tone(6, C('#fff3da')); q.line[8] = 15; q.line[11] = 255; }, () => {
    for (let k = 0; k < 7; k++) { const n = [9, 7, 7, 5, 5, 3, 3][k], d = T[k][0] + 0.07;
      for (let i = 0; i < n; i++) { const a = PI * (0.5 + ((i + 0.5) / n - 0.5) * 0.86), w = (0.27 * PI) / n, r0 = k ? 0.66 : 0.70, p = [arch(k, a - w, r0), arch(k, a + w, r0), arch(k, a, 0.95)]; for (const swap of [0, 1]) for (const e of [-1, 1]) away(o, p.map(([u, y]) => (swap ? P(d * e, u, y) : P(u, d * e, y))), S.BLANK, P(0, 0, T[k][1] - T[k][0])); } }
  });
}

/* ------------------------------------------------------------------ figures */
// Places on a figure are given as (her or his right, up, forward) in metres from the middle of the feet.
const stand = (it, bearing, y0) => { const a = (bearing * PI) / 180, fx = Math.sin(a), fz = -Math.cos(a); return (r, y, f) => [it.cx - fz * r + fx * f, y0 + y, it.cz + fx * r + fz * f]; };
// a body from a table of its outline: [height, half width, half depth, to the right, forward, how deep its folds are]
function body(o, at, T, rows, n, { folds = null, bump = null } = {}) {
  const y0 = T[0][0], y1 = T[T.length - 1][0], R = [];
  for (let i = 0; i <= rows; i++) {
    const y = y0 + ((y1 - y0) * i) / rows, w = [1, 2, 3, 4, 5].map((k) => along(T, y, k) ?? 0), row = [];
    for (let j = 0; j <= n; j++) { const a = ((j % n) / n) * PI * 2, q = 1 + (folds ? (w[4] || 0) * folds(a, y) : 0); let r = Math.sin(a) * w[0] * q, f = Math.cos(a) * w[1] * q; if (bump) { const b = bump(a, y); r += Math.sin(a) * b; f += Math.cos(a) * b; } row.push(at(w[2] + r, y, w[3] + f)); }
    R.push(row);
  }
  skin(o, R, at(along(T, (y0 + y1) / 2, 3), (y0 + y1) / 2, along(T, (y0 + y1) / 2, 4)));
}
// an arm or a sleeve: round, along a line of places, [right, up, forward, thickness, how far it hangs below]
function limb(o, at, L, n, folds = 0) {
  const R = L.map((p, i) => { const a = L[Math.max(i - 1, 0)], b = L[Math.min(i + 1, L.length - 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = unit(cross(d, Math.abs(d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0])), t = cross(s, d), up = t[1] < 0 ? -1 : 1; const row = []; for (let j = 0; j <= n; j++) { const q = ((j % n) / n) * PI * 2, w = p[3] * (1 + folds * Math.sin(q * 7 + i * 0.7)), u = Math.cos(q) * w, v = Math.sin(q) * w, h = v * up < 0 ? (p[4] || 0) * Math.abs(Math.sin(q)) : 0; row.push(at(p[0] + s[0] * u + t[0] * (v - h * up), p[1] + s[1] * u + t[1] * (v - h * up), p[2] + s[2] * u + t[2] * (v - h * up))); } return row; });
  const k = L.length >> 1; skin(o, R, at(L[k][0], L[k][1], L[k][2]));
}
const curve = (L, n) => { const out = []; for (let i = 0; i <= n; i++) { const t = (i / n) * (L.length - 1), k = Math.min(Math.floor(t), L.length - 2), f = t - k, p = (j) => L[clamp(j, 0, L.length - 1)], a = p(k - 1), b = p(k), c = p(k + 1), d = p(k + 2); out.push(b.map((v, q) => v + 0.5 * f * (c[q] - a[q] + f * (2 * a[q] - 5 * v + 4 * c[q] - d[q] + f * (3 * (v - c[q]) + d[q] - a[q]))))); } return out; };
const slab = (o, P) => { const c = [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / 8); for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) away(o, f.map((i) => P[i]), S.BLANK, c); };
const spike = (o, a, b, w) => { const d = unit(minus(b, a)), s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(s, d), q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => a.map((p, k) => p + (s[k] * u + t[k] * v) * w)); for (let i = 0; i < 4; i++) away(o, [q[i], q[(i + 1) % 4], b], S.BLANK, mix3(a, b, 0.4)); };

// Liberty: 46 m from her heels to the tip of the flame, 33.9 m to the top of her head; the pedestal under her is the map's
export function liberty(o, it, m, least) {
  const at = stand(it, 147, m.on), far = least >= 13, n = far ? 18 : 96, green = C('#7fa294');
  paint(o, green, () => {
    // the robe hangs in long folds from the waist, the cloak lies over it from her left shoulder down to her right hip
    const folds = (a, y) => { const k = 1 - smooth(20, 27, y) * 0.6; return k * (0.62 * Math.sin(a * 11 + 0.10 * y + 0.8 * Math.sin(y * 0.21)) + 0.5 * Math.sin(a * 17 - 0.07 * y + 1.9) + 0.3 * Math.sin(a * 5 + 2)); };
    const bump = (a, y) => 0.42 * smooth(-0.5, 0.5, y - 10.5 - 5.5 * Math.sin(a) - 1.2 * Math.cos(a)) * (1 - smooth(20, 25.5, y)) + 0.55 * Math.exp(-(((a - 0.5) / 0.34) ** 2)) * smooth(2, 7, y) * (1 - smooth(9, 13, y));
    body(o, at, [[-0.4, 5.9, 5.3, 0, -0.4, 0.05], [1.5, 5.7, 5.1, 0, -0.35, 0.06], [6, 5.2, 4.7, 0, -0.2, 0.075], [12, 4.85, 4.3, 0, 0, 0.075], [16, 4.85, 4.05, 0, 0.1, 0.06], [19, 4.8, 3.85, 0, 0.1, 0.05], [21.5, 4.75, 3.5, 0, 0.15, 0.045], [23.5, 4.8, 3.15, 0, 0.1, 0.04], [25.2, 4.55, 2.7, 0, 0, 0.03], [26.3, 3.7, 2.15, 0, -0.1, 0.02], [27.1, 2.2, 1.65, 0, 0, 0.01], [27.9, 1.42, 1.42, 0, 0.1, 0], [29.2, 1.32, 1.4, 0, 0.2, 0]], far ? 12 : 58, n, { folds: far ? null : folds, bump: far ? null : bump });
    // the head, with a nose and the hair put up behind
    const face = (a, y) => { const w = Math.min(a, PI * 2 - a), b = Math.abs(a - PI); return 0.42 * Math.exp(-((w / 0.17) ** 2)) * Math.exp(-(((y - 30.5) / 0.55) ** 2)) - 0.16 * Math.exp(-(((w - 0.42) / 0.2) ** 2)) * Math.exp(-(((y - 31.1) / 0.3) ** 2)) + 0.55 * Math.exp(-((b / 0.6) ** 2)) * Math.exp(-(((y - 31) / 1.1) ** 2)); };
    body(o, at, [[28.3, 0.7, 0.8, 0, 0.75, 0], [28.7, 1.1, 1.3, 0, 0.6, 0], [29.5, 1.42, 1.7, 0, 0.42, 0], [30.6, 1.56, 1.92, 0, 0.25, 0], [31.8, 1.55, 1.95, 0, 0.12, 0], [32.8, 1.3, 1.65, 0, 0, 0], [33.5, 0.8, 1.0, 0, 0, 0], [33.86, 0.03, 0.03, 0, 0, 0]], far ? 5 : 22, far ? 10 : 48, { bump: far ? null : face });
    // the crown: a band over the forehead with its windows, and seven rays
    const tilt = 0.52, up = (r, u, f) => at(r, 31.9 + u * Math.cos(tilt) + f * Math.sin(tilt) * 0.5, 0.15 + f * Math.cos(tilt) + u * Math.sin(tilt)), k = far ? 8 : 28, band = (q, u) => { const a = (q / k) * PI; return up(Math.cos(a) * 1.86, u + 0.2, Math.sin(a) * 2.2); };
    skin(o, [0, 0.45, 0.9].map((u) => Array.from({ length: k + 1 }, (_, q) => band(q, u))), at(0, 31.6, 0)); skin(o, [[], []].map((_, i) => Array.from({ length: k + 1 }, (_, q) => (i ? up(Math.cos((q / k) * PI) * 1.2, 1.1, Math.sin((q / k) * PI) * 1.5) : band(q, 0.9)))), at(0, 31, 0));
    for (let i = 0; i < 7; i++) { const a = PI * (0.5 + (i - 3) * 0.143), c = Math.cos(a), s = Math.sin(a); spike(o, up(c * 1.55, 0.5 + s * 0.35, s * 1.3), up(c * 4.55, 0.6 + s * 3.3, s * 1.9), 0.24); }
    // her right arm with the torch, her left with the tablet
    limb(o, at, curve([[2.7, 24.2, 0, 2.0], [3.9, 26.0, 0.1, 2.05], [4.8, 28.4, 0.3, 1.8], [5.35, 31, 0.5, 1.45], [5.5, 33.4, 0.65, 1.08], [5.45, 35.2, 0.75, 0.86], [5.4, 36.3, 0.8, 0.66], [5.4, 37.1, 0.85, 0.86], [5.4, 37.9, 0.85, 0.82], [5.4, 38.4, 0.85, 0.3]], far ? 8 : 34), far ? 8 : 40, far ? 0 : 0.05);
    limb(o, at, curve([[-2.6, 24.3, 0, 2.0], [-4.1, 23.2, 0.05, 1.9], [-5.0, 21.2, 0.4, 1.8, 0.4], [-5.1, 19.9, 1.6, 1.6, 0.8], [-4.8, 19.7, 3.0, 1.2, 0.7], [-4.5, 20.0, 4.2, 0.78], [-4.3, 20.3, 5.0, 0.62], [-4.2, 20.5, 5.5, 0.2]], far ? 7 : 26), far ? 8 : 36, far ? 0 : 0.05);
    const u = unit([0.10, 1, -0.24]), w = unit([0.42, 0.18, 0.88]), q = cross(u, w), c = [-5.5, 22.4, 3.0], P = []; for (const e of [-0.31, 0.31]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push(at(...c.map((v, i) => v + w[i] * x * 2.07 + u[i] * y * 3.6 + q[i] * e))); slab(o, P);
    const h = at(5.42, 0, 0.88), y = m.on; lathe(o, h[0], h[2], [[0.2, y + 35.8], [0.34, y + 38.4], [0.62, y + 38.9], [0.72, y + 39.3], [1.2, y + 39.7], [1.95, y + 40.0], [1.95, y + 41.1], [1.8, y + 41.1], [1.8, y + 40.15], [0.95, y + 40.2], [0.9, y + 41.2], [1.2, y + 41.5], [1.2, y + 41.8], [0.9, y + 41.9]], far ? 8 : 24);
  }, COVER.COPPER);
  // the flame is covered with leaf gold
  o.with((L) => { L.line[11] = 255; }, () => paint(o, C('#d0a044'), () => { const h = at(5.42, 0, 0.88), y = m.on; lathe(o, h[0], h[2], [[0.85, y + 41.8], [1.12, y + 42.5], [1.08, y + 43.3], [0.82, y + 44.2], [0.62, y + 44.9], [0.3, y + 45.6], [0.01, y + 46.05]], far ? 6 : 16); }));
  // the open gallery half way up each side of the pedestal, behind four columns
  if (m.loggia && !far) { const [y0, y1, half, cx, cz, turn] = m.loggia, c = Math.cos(turn), s = Math.sin(turn), L = (k, u, d) => { const [p, q] = [[u, d], [-d, u], [-u, -d], [d, -u]][k]; return [it.cx + cx + p * c - q * s, it.cz + cz + p * s + q * c]; };
    for (let k = 0; k < 4; k++) { paint(o, C('#3a362f'), () => { const a = L(k, -4.6, half + 0.05), b = L(k, 4.6, half + 0.05); away(o, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], S.BLANK, [it.cx + cx, y0, it.cz + cz]); }); paint(o, C('#b7aa8d'), () => { for (let i = -2; i <= 2; i++) { const p = L(k, i * 2.3, half + 0.25); lathe(o, p[0], p[1], [[0.42, y0], [0.36, y1]], 10); } }, COVER.STONE); } }
}
// Christ the Redeemer: 30 m tall with his arms 28 m from hand to hand, on a base of 8 m
export function redeemer(o, it, m, least) {
  const at = stand(it, m.bearing, 8), far = least >= 13, n = far ? 14 : 72, stone = C('#b6b5a4');
  paint(o, C('#8c877a'), () => { prism(o, ring(it, ((m.bearing - 90) * PI) / 180, 5.2), -5, 1.2, S.BLANK, S.FLAT); prism(o, ring(it, ((m.bearing - 90) * PI) / 180, 4.3), 1, 7.2, S.BLANK, S.FLAT); prism(o, ring(it, ((m.bearing - 90) * PI) / 180, 4.7), 7.2, 8, S.BLANK, S.FLAT); }, COVER.STONE);
  paint(o, stone, () => {
    const folds = (a, y) => (0.6 * Math.sin(a * 9 + 0.06 * y) + 0.5 * Math.sin(a * 14 + 1.3) + 0.25 * Math.sin(a * 4 + 0.6)) * (1 - 0.7 * smooth(18, 23, y));
    body(o, at, [[0, 3.1, 2.7, 0, 0, 0.05], [1, 3.0, 2.6, 0, 0, 0.07], [7, 2.75, 2.3, 0, 0, 0.08], [13, 2.75, 2.15, 0, 0, 0.07], [17, 3.0, 2.15, 0, 0, 0.05], [20.5, 3.35, 2.1, 0, 0, 0.04], [23, 3.4, 1.9, 0, 0, 0.03], [24.6, 2.5, 1.6, 0, 0, 0.01], [25.4, 1.25, 1.2, 0, 0.1, 0], [26.2, 1.0, 1.1, 0, 0.25, 0]], far ? 9 : 44, n, { folds: far ? null : folds });
    // the head bends forward a little, the hair falls to the shoulders
    body(o, at, [[25.3, 0.7, 0.8, 0, 0.75, 0], [26, 1.2, 1.35, 0, 0.55, 0], [27.2, 1.38, 1.6, 0, 0.42, 0], [28.5, 1.35, 1.6, 0, 0.3, 0], [29.35, 1.08, 1.3, 0, 0.22, 0], [29.75, 0.78, 0.95, 0, 0.2, 0], [29.94, 0.4, 0.5, 0, 0.2, 0], [30, 0.03, 0.03, 0, 0.2, 0]], far ? 4 : 18, far ? 8 : 40, { bump: far ? null : (a, y) => { const w = Math.min(a, PI * 2 - a); return 0.3 * Math.exp(-((w / 0.18) ** 2)) * Math.exp(-(((y - 27.4) / 0.4) ** 2)) + 0.28 * smooth(0.9, 1.6, w) * (1 - smooth(27, 29, y)); } });
    // the wide sleeves hang down from the arms
    for (const e of [-1, 1]) { limb(o, at, curve([[e * 1.6, 22.7, 0, 1.75, 0.4], [e * 4.2, 22.85, 0, 1.5, 1.1], [e * 7.5, 22.9, 0.05, 1.3, 1.5], [e * 10.3, 22.95, 0.1, 1.15, 1.35], [e * 10.7, 22.95, 0.1, 0.72]], far ? 5 : 22), far ? 8 : 30, far ? 0 : 0.045); limb(o, at, curve([[e * 10.4, 23, 0.1, 0.66], [e * 11.4, 23, 0.12, 0.6], [e * 12.4, 23.05, 0.15, 0.62], [e * 13.4, 23.05, 0.2, 0.42], [e * 14, 23.05, 0.22, 0.12]], far ? 3 : 10), far ? 6 : 14); }
  }, COVER.STONE);
}

/* ------------------------------------------------------------------ the opera house in Sydney */
// Every half of a shell is a three-cornered piece of one and the same ball, 75.2 m from its middle: a foot, the peak over the
// open end and the low end of the ridge behind. Its ribs fan out from the foot. The heights and places of the shells
// are read off photographs.
const BALL = 75.2;
function shell(o, H, [foot, peak, tail], least) {
  const F = [foot[0], foot[1], foot[2]], K = [0, peak[0], peak[1]], T = [0, tail[0], tail[1]], far = least >= 13, ns = far ? 5 : 16, nt = far ? 4 : 11;
  // the middle of the ball through three places: there are two, and the lower one is meant
  const a = minus(K, F), b = minus(T, F), n = cross(a, b), n2 = n[0] ** 2 + n[1] ** 2 + n[2] ** 2, al = a[0] ** 2 + a[1] ** 2 + a[2] ** 2, bl = b[0] ** 2 + b[1] ** 2 + b[2] ** 2, u = cross(b, n), v = cross(n, a), o3 = [0, 1, 2].map((k) => F[k] + (al * u[k] + bl * v[k]) / (2 * n2)), h = Math.sqrt(Math.max(BALL ** 2 - minus(o3, F).reduce((s, q) => s + q * q, 0), 0)) / Math.sqrt(n2), M = [1, -1].map((e) => o3.map((q, k) => q + n[k] * h * e)).sort((p, q) => p[1] - q[1])[0];
  const aK = Math.atan2(K[1] - M[1], K[2] - M[2]), aT = Math.atan2(T[1] - M[1], T[2] - M[2]), rr = Math.hypot(K[1] - M[1], K[2] - M[2]), f = unit(minus(F, M));
  const point = (s, t, r) => { const q = aT + (aK - aT) * s, g = unit(minus([0, M[1] + Math.sin(q) * rr, M[2] + Math.cos(q) * rr], M)), w = Math.acos(clamp(f[0] * g[0] + f[1] * g[1] + f[2] * g[2], -1, 1)), k0 = Math.sin((1 - t) * w) / Math.sin(w), k1 = Math.sin(t * w) / Math.sin(w); return [0, 1, 2].map((k) => M[k] + (f[k] * k0 + g[k] * k1) * r); };
  const W = (p, e) => H(p[0] * e, p[1], p[2]), S0 = Array.from({ length: ns + 1 }, (_, i) => i / ns), T0 = Array.from({ length: nt + 1 }, (_, i) => i / nt), white = C('#e2ddd0'), matt = C('#c9bfa9'), mouth = peak[1] > tail[1] ? 1 : -1;
  for (const e of [-1, 1]) {
    const c = W(M, e), out = (s0, s1, r = BALL) => skin(o, [s0, s1].map((s) => T0.map((t) => W(point(s, t, r), e))), c);
    // the tiles are bright on the lids and matt along the ribs between them
    if (far) paint(o, white, () => skin(o, S0.map((s) => T0.map((t) => W(point(s, t, BALL), e))), c), COVER.TILE);
    else { paint(o, white, () => { for (let i = 0; i < ns; i++) out(S0[i] + 0.006, S0[i + 1] - 0.006); }); paint(o, matt, () => { for (let i = 0; i <= ns; i++) out(clamp(S0[i] - 0.006, 0, 1), clamp(S0[i] + 0.006, 0, 1)); }); }
    paint(o, C('#b5a996'), () => { skin(o, S0.map((s) => T0.map((t) => W(point(s, t, BALL - 1.3), e))), c, -1); for (const s of [0, 1]) skin(o, [BALL, BALL - 1.3].map((r) => T0.map((t) => W(point(s, t, r), e))), W(point(0.5, 0.5, BALL), e)); });
  }
  // glass closes the open end a little way in, and walls the sides below the low edge
  const G = T0.map((t) => point(0.9, t, BALL - 1.4)), inner = H(0, 10, foot[2] - mouth * 6); clad(o, { win: CURTAIN, mat: MAT.GLASS, fl: 4.2, top: 70, seed: FLUSH, col: '#4a4438', trim: '#6a5a45', lit: 0.8, warm: 0.85 }, () => { for (let i = 0; i < nt; i++) { const p = G[i], q = G[i + 1], b = 2.2; if (p[0] < 0.3) continue; away(o, [W(p, -1), W(p, 1), W(q, 1), W(q, -1)], S.WALL, inner, [(40 - p[0]) / b, (40 + p[0]) / b, (40 + q[0]) / b, (40 - q[0]) / b], b); } });
  paint(o, C('#8f7f6b'), () => { for (const e of [-1, 1]) for (let i = 0; i < nt; i++) { const p = point(0.03, T0[i], BALL - 1.2), q = point(0.03, T0[i + 1], BALL - 1.2); p[0] = Math.max(p[0], 0); q[0] = Math.max(q[0], 0); away(o, [W([p[0], 10.5, p[2]], e), W([q[0], 10.5, q[2]], e), W(q, e), W(p, e)], S.BLANK, H(0, 10, foot[2] + mouth * 12)); } });
}
export function sails(o, it, m, least) {
  const P = m.podium.map((v, i) => v + (i & 1 ? it.cz : it.cx)), a = (13.5 * PI) / 180, nx = Math.sin(a), nz = -Math.cos(a), on = 11, off = (d) => d + it.cx * nx + it.cz * nz, stone = C('#a48f7d'), top = C('#ad9b89');
  paint(o, stone, () => {
    const Q = clipHalf(P, nx, nz, off(-92), 1); walls(o, Q, -6, on, { surf: S.BLANK }); o.with((q) => q.tone(1, top), () => deck(o, Q, [], on, S.FLAT));
    // the great steps down to the south, as wide as the building
    const n = least >= 13 ? 4 : 18, west = [-80.8, 108.2], east = [3, 128], K = 32; for (let i = 0; i < n; i++) { const d0 = (K * i) / n, d1 = K, y = 1 + ((on - 1) * (i + 1)) / n, p = (q, d) => [it.cx + q[0] + nx * d, it.cz + q[1] + nz * d], R = [...p(west, d0), ...p(east, d0), ...p(east, d1), ...p(west, d1)]; walls(o, R, i ? 1 + ((on - 1) * i) / n : -5, y, { surf: S.BLANK, skip: (x0, z0, x1, z1, k) => k === 2 }); o.with((q) => q.tone(1, top), () => deck(o, [...p(west, d0), ...p(east, d0), ...p(east, (K * (i + 1)) / n), ...p(west, (K * (i + 1)) / n)], [], y, S.FLAT)); }
  }, COVER.STONE);
  const hall = (x, z, bearing, k, list) => { const b = (bearing * PI) / 180, fx = Math.sin(b), fz = -Math.cos(b), H = (r, y, f) => [it.cx + x - fz * r + fx * f, y, it.cz + z + fx * r + fz * f], hy = (y) => on + (y - on) * k; for (const [w, zf, yk, zk, yt, zt] of list) shell(o, H, [[w * k, on, zf * k], [hy(yk), zk * k], [hy(yt), zt * k]], least); };
  hall(-36.7, 5, 9, 1, [[17, -34, 41, -59, 23, -14], [24.5, -9, 63, 19, 27, -31], [20.5, 19, 47, 43, 27, 0], [14.5, 41, 31, 60, 19.5, 24]]);
  hall(15.6, 6, 18, 0.83, [[17, -34, 41, -58, 23, -14], [24, -9, 60, 18, 27, -31], [20, 18, 46, 41, 27, 0], [14.5, 39, 31, 57, 19.5, 23]]);
  hall(-57, 82, 13.5, 0.42, [[17, -8, 41, -32, 25, 8], [18, 12, 47, 36, 25, -8]]);
}

/* ------------------------------------------------------------------ Paris */
// The pyramid in the court of the Louvre: panes in thin frames on all four slopes.
export function panes(o, it, m) {
  const B = ring(it, m.turn, m.half), c = [it.cx, 0, it.cz], T = [it.cx, m.h, it.cz], n = m.half > 9 ? 18 : 4;
  clad(o, { win: CURTAIN, mat: MAT.GLASS, fl: 1.8, top: m.h, seed: FLUSH, col: '#8ea6b0', trim: '#9ba3a8', lit: 0.9, warm: 0.7, roof: '#9ba3a8' }, () => { for (let i = 0; i < 4; i++) { const [a, b] = sideOf(B, 0, B, 0, i); away(o, [a, b, T], S.WALL, c, [0, n, n / 2], (m.half * 2) / n); } });
}
