// blocks.js — what the landmarks (landmarks.js, famous.js) are put together from.
import { SURF as S } from './solid.js?v=wf31';
import { C, COVER } from './regions.js?v=wf31';

export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// a square bar from one place to another
export function bar(o, a, b, w) {
  const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(s, d), h = w / 2, at = (p, u, v) => [p[0] + (s[0] * u + t[0] * v) * h, p[1] + (s[1] * u + t[1] * v) * h, p[2] + (s[2] * u + t[2] * v) * h];
  for (const [n, u0, v0, u1, v1] of [[s, 1, -1, 1, 1], [t, 1, 1, -1, 1], [[-s[0], -s[1], -s[2]], -1, 1, -1, -1], [[-t[0], -t[1], -t[2]], -1, -1, 1, -1]]) {
    const q = o.n; for (const p of [at(a, u0, v0), at(a, u1, v1), at(b, u1, v1), at(b, u0, v0)]) o.v(p[0], p[1], p[2], n[0], n[1], n[2], 0, S.SMOOTH);
    o.tri(q, q + 1, q + 2); o.tri(q, q + 2, q + 3);
  }
}
// a flat piece with four corners, turned to face away from the place c; with `us` (how far along its wall each corner
// is, in bays) and the width of a bay it can have windows
export function away(o, p, surf, c, us = null, bay = 0) {
  let n = unit(cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]])); const back = n[0] * (p[0][0] - c[0]) + n[1] * (p[0][1] - c[1]) + n[2] * (p[0][2] - c[2]) < 0; if (back) n = n.map((v) => -v);
  const q = o.n; p.forEach((v, i) => o.v(v[0], v[1], v[2], n[0], n[1], n[2], us ? us[i] : 0, surf, bay)); if (back) { o.tri(q, q + 2, q + 1); if (p.length > 3) o.tri(q, q + 3, q + 2); } else { o.tri(q, q + 1, q + 2); if (p.length > 3) o.tri(q, q + 2, q + 3); }
}
// a curved skin: rows of places, as many in each, lit as round. It faces away from the place c (or towards it: out = -1)
export function skin(o, rows, c, out = 1, surf = S.SMOOTH) {
  const m = rows.length, n = rows[0].length, N = [], loop = Math.hypot(...minus(rows[m >> 1][0], rows[m >> 1][n - 1])) < 1e-6; let side = 0;
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    const L = j > 0 ? j - 1 : loop ? n - 2 : 0, M = j < n - 1 ? j + 1 : loop ? 1 : n - 1, U = Math.max(i - 1, 0), D = Math.min(i + 1, m - 1); let u = minus(rows[i][M], rows[i][L]), w = minus(rows[D][j], rows[U][j]);
    // (where a row, or a column, draws together in one point its direction is taken from the one beside it)
    if (Math.hypot(...u) < 1e-6) { const R = rows[i < m / 2 ? D : U]; u = minus(R[M], R[L]); } if (Math.hypot(...w) < 1e-6) { const k = j < n / 2 ? M : L; w = minus(rows[D][k], rows[U][k]); }
    let v = cross(u, w);
    v = unit(v); N.push(v); const p = rows[i][j]; side += v[0] * (p[0] - c[0]) + v[1] * (p[1] - c[1]) + v[2] * (p[2] - c[2]);
  }
  const f = side * out < 0 ? -1 : 1, v0 = o.n; for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const p = rows[i][j], v = N[i * n + j]; o.v(p[0], p[1], p[2], v[0] * f, v[1] * f, v[2] * f, 0, surf); }
  for (let i = 0; i + 1 < m; i++) for (let j = 0; j + 1 < n; j++) { const a = v0 + i * n + j, b = a + 1, d = a + n, e = d + 1; if (f > 0) { o.tri(a, b, e); o.tri(a, e, d); } else { o.tri(a, e, b); o.tri(a, d, e); } }
}
export const sideOf = (P, a, Q, b, i) => { const n = P.length / 2, j = (i + 1) % n; return [[P[i * 2], a, P[i * 2 + 1]], [P[j * 2], a, P[j * 2 + 1]], [Q[j * 2], b, Q[j * 2 + 1]], [Q[i * 2], b, Q[i * 2 + 1]]]; };
export const along = (T, y, k = 1) => { for (let i = 1; i < T.length; i++) if (y <= T[i][0]) { const a = T[i - 1], b = T[i], t = (y - a[0]) / (b[0] - a[0]); return a[k] + (b[k] - a[k]) * t; } return T[T.length - 1][k]; };
export const ring = (it, turn, h, k = h) => { const c = Math.cos(turn), s = Math.sin(turn); return [[-h, -k], [h, -k], [h, k], [-h, k]].flatMap(([u, v]) => [it.cx + u * c - v * s, it.cz + u * s + v * c]); };
// all of a piece in one colour (which is also what it is lit up in at night, where a landmark is)
export const paint = (o, c, f, cover = COVER.SLAB) => o.with((q) => { q.tone(0, c); q.tone(1, c); q.tone(6, c); q.cover(cover, 0); }, f);
// For a while, walls with windows of another kind (the numbers of a line of the style table: solid.js). top: how high the wall goes
export function clad(o, d, f) {
  o.with((q) => {
    const L = q.line, b = (v) => Math.round(Math.min(Math.max(v, 0), 1) * 255); for (const [k, at] of [['col', 0], ['roof', 1], ['trim', 4], ['accent', 6]]) if (d[k]) q.tone(at, C(d[k]));
    if (d.cover !== undefined) q.cover(d.cover, 0); L[8] = d.win + 16 * (d.gnd || 0); L[9] = Math.round(d.fl * 10); L[10] = d.mat + 16 * (d.frame || 0); L[11] = b(d.lit ?? 0.35); L[3] = b(d.warm ?? 0.3); L[27] = d.flags || 0; L[28] = b(d.ww ?? 0.5); L[29] = b(d.wh ?? 0.55); L[30] = b(d.sill ?? 0.25);
    const H = Math.round(d.top / 0.02), s = Math.floor((d.seed ?? 0.5) * 65535); L[12] = H & 255; L[13] = H >> 8; L[14] = s & 255; L[15] = s >> 8;
  }, f);
}
// The shader draws some things by the building's number: a number for which a wall of glass has flush panes and no
// floors of machines (facade.js), and one for which a stone wall has none of those either.
const drawn = (ok) => { for (let i = 1; i < 4000; i++) if (ok(i / 4001)) return i / 4001; return 0.5; }, fr = (v) => v - Math.floor(v);
export const FLUSH = drawn((s) => fr(s * 13.7) > 0.9 && fr(s * 37) > 0.4 && fr(s * 71.3) > 0.6), FINS = drawn((s) => { const t = fr(s * 13.7); return t > 0.4 && t < 0.65 && fr(s * 37) > 0.4 && fr(s * 57) > 0.6; }), PLAIN = drawn((s) => fr(s * 37) > 0.7);
