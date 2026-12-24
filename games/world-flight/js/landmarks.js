// landmarks.js — a handful of places the map cannot tell the shape of, or not what they are made of.
//
// Most famous buildings are drawn in the map in parts of different heights, and shapes.js builds those like any
// other. Two things are missing there: what cannot be put together from upright blocks (an iron tower, a pyramid, an
// arch), which is built here whole in place of the map's blocks; and what a building is faced with, which is given
// here for a few that everyone knows. Heights and widths are the published ones, rounded; the ironwork is made up to
// look right, it is not a survey.
import { clamp, earcut } from './plan.js?v=wf23';
import { cross, unit, bar, away, sideOf, along, ring, paint } from './blocks.js?v=wf23';
import { freedom, mast, crown, liberty, redeemer, sails, panes } from './famous.js?v=wf23';
import { SPANS } from './bridges.js?v=wf23';
import { deck, prism, lathe, cone, domeProf, SURF as S } from './solid.js?v=wf23';
import { C, MAT, COVER } from './regions.js?v=wf23';

/* ------------------------------------------------------------------ an iron lattice tower on four legs */
function lattice(o, it, m, least) {
  const { half, leg, join, floors, turn, decks, colours, arch } = m, cs = Math.cos(turn), sn = Math.sin(turn), P = (u, v, y) => [it.cx + u * cs - v * sn, y, it.cz + u * sn + v * cs], coarse = least >= 13;
  const colourAt = (y) => { let c = colours[0][1]; for (const q of colours) if (y >= q[0]) c = q[1]; return C(c); };
  if (least >= 26) {
    // from so far off that its bars are thinner than a dot: as solid as it looks from there
    for (let i = 0; i + 1 < floors.length; i++) { const a = floors[i], b = floors[i + 1]; paint(o, colourAt((a + b) / 2), () => { for (const [u, v] of a < join ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[0, 0]]) { const box = (y) => { const H = along(half, y), w = a < join ? along(leg, y) * 0.62 : H * 1.25, x = u ? u * (H - along(leg, y) / 2) : 0, z = v ? v * (H - along(leg, y) / 2) : 0; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => P(x + p * w / 2, z + q * w / 2, y)); }, A = box(a), B = box(b), mid = [0, 1, 2].map((t) => (A[0][t] + A[2][t] + B[0][t] + B[2][t]) / 4); for (let k = 0; k < 4; k++) away(o, [A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]], S.SMOOTH, mid); } }); }
  } else for (let i = 0; i + 1 < floors.length; i++) {
    const a = floors[i], b = floors[i + 1], n = coarse ? 1 : Math.max(1, Math.round((b - a) / (a < join ? along(leg, a) * 0.8 : along(half, a) * 1.5))), low = a < join - 0.5, thick = (y) => clamp(along(half, y) * 0.03, 0.34, 1.3) * (coarse ? 1.6 : 1);
    for (let k = 0; k < n; k++) {
      const y0 = a + ((b - a) * k) / n, y1 = a + ((b - a) * (k + 1)) / n, w = thick(y0);
      paint(o, colourAt((y0 + y1) / 2), () => {
        const tube = (corner) => {
          const A = corner(y0), B = corner(y1);
          for (let c = 0; c < 4; c++) {
            const d = (c + 1) % 4; bar(o, A[c], B[c], w); bar(o, B[c], B[d], w * 0.6); bar(o, A[c], B[d], w * 0.55); bar(o, A[d], B[c], w * 0.55);
            // the bars between the bars: seen from close by it is lattice within lattice
            if (!coarse && w > 0.42) { const M = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], e = M(A[c], B[c], 0.5), f = M(A[d], B[d], 0.5), g = M(A[c], A[d], 0.5), h = M(B[c], B[d], 0.5), x = w * 0.26; bar(o, e, f, x); bar(o, g, h, x); bar(o, e, h, x); bar(o, h, f, x); bar(o, f, g, x); bar(o, g, e, x); }
          }
        };
        if (low) for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) tube((y) => { const H = along(half, y), L = H - along(leg, y); return [P(u * H, v * H, y), P(u * L, v * H, y), P(u * L, v * L, y), P(u * H, v * L, y)]; });
        else tube((y) => { const H = along(half, y); return [P(H, H, y), P(-H, H, y), P(-H, -H, y), P(H, -H, y)]; });
      });
    }
  }
  if (arch && least < 26) paint(o, colourAt(10), () => {
    // the great arches between its feet
    const N = coarse ? 12 : 26, bow = (r, t) => { const y = arch.y + r * Math.sin(t), H = along(half, y) - 0.6; return [r * Math.cos(t), y, H]; };
    for (let side = 0; side < 4; side++) { const T = (p) => (side & 1 ? P(p[2] * (side > 1 ? -1 : 1), p[0], p[1]) : P(p[0], p[2] * (side > 1 ? -1 : 1), p[1]));
      for (let i = 0; i < N; i++) { const t0 = (i / N) * Math.PI, t1 = ((i + 1) / N) * Math.PI, a0 = T(bow(arch.r, t0)), a1 = T(bow(arch.r, t1)), b0 = T(bow(arch.r + 3.4, t0)), b1 = T(bow(arch.r + 3.4, t1)); bar(o, a0, a1, 0.9); bar(o, b0, b1, 0.7); bar(o, a0, b1, 0.35); bar(o, b0, a1, 0.35); } }
  });
  for (const [y, h, t, c, out] of decks) paint(o, C(c), () => { prism(o, ring(it, turn, h), y, y + t, S.BLANK, S.FLAT); deck(o, ring(it, turn, h), [], y, S.UNDER, true); if (out && !coarse) { const R = ring(it, turn, h + out), Y = y + t; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, A = [R[i * 2], Y, R[i * 2 + 1]], B = [R[j * 2], Y, R[j * 2 + 1]]; bar(o, A, B, 0.5); bar(o, [A[0], Y + 1.1, A[2]], [B[0], Y + 1.1, B[2]], 0.12); const n = Math.round(h); for (let k = 0; k <= n; k++) { const x = A[0] + (B[0] - A[0]) * k / n, z = A[2] + (B[2] - A[2]) * k / n; bar(o, [x, Y, z], [x, Y + 1.1, z], 0.08); } } } });
  for (const [prof, c, sides] of m.masts) paint(o, C(c), () => lathe(o, it.cx, it.cz, prof, sides));
}

/* ------------------------------------------------------------------ the others */
function pyramid(o, it, m, least) {
  const n = least ? 1 : m.courses, H = m.h, c = C(m.colour);
  if (n === 1) { o.with((q) => { q.tone(1, c); q.cover(m.cover ?? COVER.STONE, 0); }, () => cone(o, ring(it, m.turn || 0, m.half), m.cover ? 0 : -3, it.cx, it.cz, H, S.SLOPE)); return; }
  // course upon course, each a little uneven, as they are left since the smooth casing went
  o.with((q) => { q.tone(0, c); q.tone(1, c.map((v) => v * 1.08)); q.cover(COVER.STONE, 0); }, () => {
    const y = (k) => (k ? (H * k) / n : -6);
    for (let k = 0; k < n; k++) {
      const top = y(k + 1), cased = m.cased && k > n * m.cased, r = m.half * (1 - (k + (cased ? 0.5 : 0)) / n) + (cased ? 0 : (Math.sin(k * 12.9898) * 43758.5453 % 1) * 0.16), next = m.half * (1 - (k + 1) / n), A = ring(it, 0, r), B = ring(it, 0, Math.max(next - 0.2, 0.2));
      const in0 = [it.cx, -900, it.cz]; for (let i = 0; i < 4; i++) { away(o, sideOf(A, y(k), A, top, i), S.BLANK, [it.cx, y(k), it.cz]); away(o, sideOf(A, top, B, top, i), S.FLAT, in0); }
    }
  });
}
function obelisk(o, it, m) {
  const A = ring(it, m.turn, m.half), B = ring(it, m.turn, m.top), [y0, y1] = [m.shaft, m.h], mid = 46, k = m.half + (m.top - m.half) * (mid / y0), M = ring(it, m.turn, k);
  const side = (P, a, Q, b, c) => paint(o, C(c), () => { for (let i = 0; i < 4; i++) away(o, sideOf(P, a, Q, b, i), S.BLANK, [it.cx, a, it.cz]); });
  side(A, -3, M, mid, m.colours[0]); side(M, mid, B, y0, m.colours[1]); paint(o, C(m.colours[1]), () => cone(o, B, y0, it.cx, it.cz, y1, S.BLANK));
}
// the steel arch over the Mississippi: a hanging chain turned upside down, three-sided, thinner towards the top
function chain(o, it, m, least) {
  const n = least >= 13 ? 24 : 72, c = Math.cos(m.turn), s = Math.sin(m.turn), at = (x) => m.h - 2.4 - 20.96 * (Math.cosh(x / 30.38) - 1), foot = (() => { let lo = 0, hi = 140; for (let i = 0; i < 40; i++) { const q = (lo + hi) / 2; if (at(q) > -4) lo = q; else hi = q; } return lo; })();
  paint(o, C(m.colour), () => {
    let prev = null; const v0 = [];
    for (let i = 0; i <= n; i++) {
      // even steps along the curve, not along the ground
      const q = -1 + (2 * i) / n, x = foot * Math.sign(q) * (1 - (1 - Math.abs(q)) ** 1.75), y = at(x), dx = 1, dy = -Math.sinh(x / 30.38) * 0.69, l = Math.hypot(dx, dy), tx = dx / l, ty = dy / l, w = 5.2 + (16.5 - 5.2) * clamp(1 - y / m.h, 0, 1), r = w / Math.sqrt(3);
      // one side faces out, the point is inside
      const P = [[-0.5 * r, w / 2], [-0.5 * r, -w / 2], [r, 0]].map(([d, k]) => [x + ty * d, y - tx * d, k]).map(([u, h, k]) => [it.cx + u * c - k * s, h, it.cz + u * s + k * c]);
      if (prev) for (let k = 0; k < 3; k++) { const j = (k + 1) % 3, a = prev[k], b = prev[j], d = P[j], e = P[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]]; let N = unit(cross(u, v)); const mid = [(prev[0][0] + prev[1][0] + prev[2][0]) / 3, (prev[0][1] + prev[1][1] + prev[2][1]) / 3, (prev[0][2] + prev[1][2] + prev[2][2]) / 3], out = N[0] * (a[0] + b[0] - 2 * mid[0]) + N[1] * (a[1] + b[1] - 2 * mid[1]) + N[2] * (a[2] + b[2] - 2 * mid[2]); if (out < 0) N = N.map((t) => -t); const q0 = o.n; for (const p of [a, b, d, e]) o.v(p[0], p[1], p[2], N[0], N[1], N[2], 0, S.SMOOTH); if (out < 0) { o.tri(q0, q0 + 2, q0 + 1); o.tri(q0, q0 + 3, q0 + 2); } else { o.tri(q0, q0 + 1, q0 + 2); o.tri(q0, q0 + 2, q0 + 3); } }
      prev = P;
    }
  });
}

// A wall with a pointed niche in it. at(u, y, d) gives the place u along the wall, y up, d in from its face; the wall
// runs from -w to w and y0 to y1, the niche is a wide each way, rises to ya and goes in by `deep`.
function niche(o, at, w, y0, y1, a, ya, deep, back) {
  const ys = y0 + (ya - y0) * 0.6, A = [[-a, y0]], N = 9; for (let i = 0; i <= N * 2; i++) { const t = (i / N - 1), q = 1 - Math.abs(t), e = q * Math.PI / 2; A.push([a * Math.sign(t) * Math.cos(e), ys + (ya - ys) * (0.82 * Math.sin(e) + 0.18 * q ** 4)]); } A.push([a, y0]);
  const n = unit(cross([at(1, 0, 0)[0] - at(0, 0, 0)[0], 0, at(1, 0, 0)[2] - at(0, 0, 0)[2]], [0, 1, 0])), f = at(0, y0, 0), g = at(0, y0, 1), s = n[0] * (f[0] - g[0]) + n[2] * (f[2] - g[2]) < 0 ? -1 : 1, nx = n[0] * s, nz = n[2] * s;
  const sheet = (Q, d) => { const v0 = o.n, t = earcut(Q.flat(), []); for (const [u, y] of Q) { const p = at(u, y, d); o.v(p[0], p[1], p[2], nx, 0, nz, 0, S.BLANK); } for (let i = 0; i < t.length; i += 3) { const [i0, i1, i2] = [Q[t[i]], Q[t[i + 1]], Q[t[i + 2]]], cr = (i1[0] - i0[0]) * (i2[1] - i0[1]) - (i2[0] - i0[0]) * (i1[1] - i0[1]); if ((cr > 0) === (s > 0)) o.tri(v0 + t[i], v0 + t[i + 1], v0 + t[i + 2]); else o.tri(v0 + t[i], v0 + t[i + 2], v0 + t[i + 1]); } };
  sheet([[-w, y0], ...A, [w, y0], [w, y1], [-w, y1]], 0);
  const c = at(0, (y0 + ya) / 2, deep / 2); for (let i = 0; i + 1 < A.length; i++) { const p = [at(A[i][0], A[i][1], 0), at(A[i + 1][0], A[i + 1][1], 0), at(A[i + 1][0], A[i + 1][1], deep), at(A[i][0], A[i][1], deep)], m = [0, 1, 2].map((k) => (p[0][k] + p[2][k]) / 2); away(o, p, S.BLANK, m.map((v, k) => v * 2 - c[k])); }
  back(() => sheet(A, deep));
}
// the Taj Mahal: a tomb with cut corners and deep niches under an onion dome, on a square terrace with four towers
function tomb(o, it, m, least) {
  const at = (x, y, z) => [it.cx + x, y, it.cz + z], box = (x0, z0, x1, z1) => [x0, z0, x1, z0, x1, z1, x0, z1].map((v, i) => v + (i & 1 ? it.cz : it.cx)), T = 6, R = 27.5, white = C(m.colour), n = least >= 13 ? 14 : 36, shade = (f) => paint(o, white.map((v) => v * 0.72), f, COVER.STONE);
  paint(o, white, () => {
    prism(o, box(-47.5, -47.5, 47.5, 47.5), -6, T, S.BLANK, S.FLAT);
    const h = 28.5, k = 9.5, E = [-h + k, -h, h - k, -h, h, -h + k, h, h - k, h - k, h, -h + k, h, -h, h - k, -h, -h + k];
    deck(o, E.map((v, i) => v + (i & 1 ? it.cz : it.cx)), [], R, S.FLAT);
    for (let i = 0; i < 8; i++) {
      const x0 = E[i * 2], z0 = E[i * 2 + 1], j = (i + 1) % 8, x1 = E[j * 2], z1 = E[j * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, wall = (mid, out = 0) => (u, y, d) => at(x0 + ux * (mid + u) - uz * (d - out), y, z0 + uz * (mid + u) + ux * (d - out)), two = (mid, w) => { const F = wall(mid), M = (T + R) / 2; if (least >= 26) { away(o, [F(-w, T, 0), F(w, T, 0), F(w, R + 0.9, 0), F(-w, R + 0.9, 0)], S.BLANK, at(0, T, 0)); return; } niche(o, F, w, T, M, w * 0.6, M - 1.4, 2.6, shade); niche(o, F, w, M, R + 0.9, w * 0.6, R - 1.6, 2.6, shade); };
      if (i & 1) { two(L / 2, L / 2); continue; }
      const p = 10.4, F = wall(L / 2, 1.1), top = 33.6; two((L / 2 - p) / 2, (L / 2 - p) / 2); two(L - (L / 2 - p) / 2, (L / 2 - p) / 2);
      if (least >= 26) away(o, [F(-p, T, 0), F(p, T, 0), F(p, top, 0), F(-p, top, 0)], S.BLANK, at(0, T, 0)); else niche(o, F, p, T, top, 6.6, 28, 6, shade);
      // the great front's own sides, top and back, standing up above the roof
      const c = at(0, T, 0); for (const u of [-p, p]) { away(o, [F(u, T, 0), F(u, T, 1.1), F(u, top, 1.1), F(u, top, 0)], S.BLANK, F(0, T, 0.5)); away(o, [F(u, R, 1.1), F(u, R, 3), F(u, top, 3), F(u, top, 1.1)], S.BLANK, F(0, T, 2)); } away(o, [F(-p, top, 0), F(p, top, 0), F(p, top, 3), F(-p, top, 3)], S.FLAT, c); away(o, [F(-p, R, 3), F(p, R, 3), F(p, top, 3), F(-p, top, 3)], S.BLANK, F(0, R, 0));
      if (least < 13) for (const u of [-p, p]) { const q = F(u, 0, 0.2); lathe(o, q[0], q[2], [[0.55, T], [0.5, top + 0.6], [0.8, top + 1], [0.35, top + 1.6], [0.3, top + 3.2], [0.02, top + 4.6]], 8); }
    }
    lathe(o, it.cx, it.cz, [[10.9, R], [10.9, 35.4], [11.3, 35.6], [11.3, 36.2], [10.4, 36.4]], n);
    // the dome is widest a little above where it starts
    lathe(o, it.cx, it.cz, [[10.4, 36.4], [11.2, 38], [11.75, 40.2], [11.9, 42.4], [11.65, 45], [10.9, 48], [9.6, 51], [7.6, 54.2], [5.2, 57], [2.9, 59.4], [1.5, 61.4], [0.9, 63.4]], n);
    lathe(o, it.cx, it.cz, [[2.6, 60.2], [2.9, 60.8], [1.1, 62.6], [0.7, 64.4]], 14);
    const kiosk = (x, z, y, r, up) => { lathe(o, it.cx + x, it.cz + z, [[r * 1.12, y], [r * 1.12, y + 0.5], [0.05, y + 0.5]], 16); if (least < 13) for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; lathe(o, it.cx + x + Math.cos(a) * r * 0.9, it.cz + z + Math.sin(a) * r * 0.9, [[r * 0.1, y + 0.4], [r * 0.08, y + up]], 6); } else lathe(o, it.cx + x, it.cz + z, [[r * 0.8, y], [r * 0.8, y + up]], 8); lathe(o, it.cx + x, it.cz + z, [[0.05, y + up - 0.05], [r * 1.32, y + up - 0.1], [r * 1.3, y + up + 0.15], [r, y + up + 0.5]], 16); lathe(o, it.cx + x, it.cz + z, domeProf(r, y + up + 0.5, r * 1.02, 7, 0.16), 18); lathe(o, it.cx + x, it.cz + z, [[r * 0.08, y + up + r * 1.4], [0.02, y + up + r * 2]], 5); };
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      kiosk(x * 16.6, z * 16.6, R, 4.1, 5.4);
      const X = it.cx + x * 46, Z = it.cz + z * 46, r = (y) => 2.95 - (y - T) * 0.026, q = [[3.5, -5], [3.5, T + 1], [r(T), T + 1.2]]; for (const y of [17.5, 29.5, 40]) q.push([r(y), y - 1.5], [r(y) + 1.15, y], [r(y) + 1.15, y + 1], [r(y) + 1, y + 1], [r(y) + 1, y + 0.1], [r(y) - 0.05, y + 0.1]);
      lathe(o, X, Z, q, least >= 13 ? 8 : 18); kiosk(x * 46, z * 46, 40.1, 1.75, 2.9);
    }
  }, COVER.STONE);
  paint(o, C('#a98b45'), () => lathe(o, it.cx, it.cz, [[0.5, 63.8], [0.35, 66], [0.8, 66.8], [0.3, 67.6], [0.55, 69], [0.18, 70], [0.04, 73]], 8));
}

/* ------------------------------------------------------------------ the list */
const steps = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n), IRON = '#6c5a45', RED = '#d1492c', WHITE = '#e4e0d8';
// at: latitude, longitude; r: metres round it in which the map's own blocks give way (build) or are dressed (the others)
// over: of the map's blocks only those that reach higher than this give way, the rest stay and are dressed; flood: how
// brightly it is lit up at night; shiny: of bright steel; level, peak, flat, edge: see levelled()
export const MARKS = [
  { name: 'Eiffel Tower', at: [48.85826, 2.2945], r: 75, h: 330, size: 62.5, flood: 0.95, build: lattice, turn: Math.PI / 4, join: 180, half: [[0, 62.5], [20, 52], [40, 42.5], [57, 35], [80, 27.5], [115, 19], [150, 13], [190, 8.8], [230, 6.6], [276, 5]], leg: [[0, 25], [57, 15], [115, 10.5], [150, 9.8], [180, 9.5]], floors: [0, 28, 55, 85, 114, 145, 180, 212, 244, 276], arch: { r: 36.5, y: 3 }, colours: [[0, IRON]],
    decks: [[54.5, 36, 3.6, IRON, 1.6], [58.1, 30, 4.6, '#5f5344', 0], [113, 20.5, 3.4, IRON, 1.4], [116.4, 14.5, 4.2, '#5f5344', 0], [274, 8.2, 3.2, IRON, 0.6], [277.2, 6.2, 8.2, '#5f5344', 0]], masts: [[[[5, 285.4], [4.2, 289], [2.4, 293], [2.2, 297], [2.8, 297.2], [2.8, 299], [1.2, 300.5], [0.9, 312], [0.5, 322], [0.12, 330]], IRON, 10]] },
  { name: 'Tokyo Tower', at: [35.65859, 139.74544], r: 62, h: 333, size: 44, flood: 0.75, build: lattice, turn: -0.997, join: 118, half: [[0, 44], [21, 33.5], [53, 23.5], [66, 19.8], [88, 15.2], [120, 11.5], [150, 9.4], [200, 6.2], [248, 4]], leg: [[0, 9], [53, 7.4], [100, 6.4], [120, 6]], floors: [0, 21, 40, 60, 80, 100, 118, 143, 170, 197, 222, 248], colours: [[0, RED], [156, WHITE], [178, RED], [200, WHITE], [223, RED]],
    decks: [[17, 24, 5, '#cfcac0', 0], [143, 14, 5.6, WHITE, 0], [149, 14.6, 5.2, WHITE, 0], [248, 6.2, 5.5, WHITE, 0]], masts: [[[[2.4, 253], [2.2, 268], [1.9, 268.2], [1.7, 285]], WHITE, 10], [[[1.7, 285], [1.5, 302]], RED, 10], [[[1.2, 302], [0.9, 318]], WHITE, 8], [[[0.7, 318], [0.12, 333]], RED, 8]] },
  { name: 'Great Pyramid', at: [29.97917, 31.13422], r: 100, h: 138.8, size: 115, build: pyramid, half: 115, courses: 110, colour: '#b39b74', mat: MAT.STONE, level: 60 },
  { name: 'Pyramid of Khafre', at: [29.97599, 31.13074], r: 100, h: 136.4, size: 106, build: pyramid, half: 106, courses: 104, cased: 0.78, colour: '#b59f7b', mat: MAT.STONE, level: 70 },
  { name: 'Pyramid of Menkaure', at: [29.97251, 31.12825], r: 60, h: 61, size: 52, build: pyramid, half: 52, courses: 46, colour: '#b09672', mat: MAT.STONE, level: 72 },
  { name: 'the glass pyramid of the Louvre', at: [48.86104, 2.33584], r: 22, h: 21.6, size: 17.7, build: panes, half: 17.7, turn: 0.488, flood: 0.3 },
  { name: 'a small pyramid beside it', at: [48.861394, 2.336078], r: 6, h: 5, size: 4, build: panes, half: 4, turn: 0.488, flood: 0.3 },
  { name: 'a small pyramid beside it', at: [48.860627, 2.335638], r: 6, h: 5, size: 4, build: panes, half: 4, turn: 0.488, flood: 0.3 },
  { name: 'a small pyramid beside it', at: [48.860866, 2.336443], r: 6, h: 5, size: 4, build: panes, half: 4, turn: 0.488, flood: 0.3 },
  { name: 'the Louvre', at: [48.8611, 2.3358], r: 400, palace: [20000, 18, 6.2], col: '#cbc2af' },
  { name: 'Washington Monument', at: [38.88948, -77.03524], r: 14, h: 169.3, size: 8.4, flood: 0.5, build: obelisk, turn: 0, half: 8.4, top: 5.25, shaft: 152.4, colours: ['#d3ccbd', '#c6bdab'], mat: MAT.STONE },
  { name: 'Gateway Arch', at: [38.62462, -90.18497], r: 104, h: 192, size: 96, flood: 0.25, shiny: 1, build: chain, turn: Math.atan2(-173, 55), colour: '#aeb3b8' },
  // what these are faced with
  { name: 'the tombs round the pyramids', at: [29.9765, 31.1325], r: 650, plain: MAT.STONE, col: '#ab946d', low: 5 },
  { name: 'Taj Mahal', at: [27.17501, 78.04215], r: 85, h: 73, size: 47.5, build: tomb, colour: '#e9e5dc', mat: MAT.STONE },
  { name: 'United States Capitol', at: [38.88981, -77.00915], r: 130, sacred: 1, col: '#dcd8ce', roof: '#cfccc4' },
  { name: 'Saint Peter', at: [41.90217, 12.45394], r: 150, sacred: 1, col: '#c4b89c', roof: '#8d9896' },
  { name: 'Palace of Westminster', at: [51.4996, -0.1247], r: 172, sacred: 1, col: '#a99b80', roof: '#5d6163' },
  { name: 'Arc de Triomphe', at: [48.87379, 2.29503], r: 40, plain: MAT.STONE, col: '#cdbf9f' },
  { name: 'Brandenburg Gate', at: [52.51627, 13.37771], r: 30, plain: MAT.STONE, col: '#bfae8c' },
  { name: 'Leaning Tower of Pisa', at: [43.72296, 10.39658], r: 14, plain: MAT.STONE, col: '#d8d2c4' },
  { name: 'CN Tower', at: [43.64257, -79.38706], r: 45, plain: MAT.CONCRETE, col: '#b5b0a6' },
  { name: 'Space Needle', at: [47.6205, -122.3493], r: 30, plain: MAT.METAL, col: '#d9d6cc' },
  { name: 'Berlin television tower', at: [52.52082, 13.40945], r: 22, plain: MAT.CONCRETE, col: '#c4c2bc' },
  { name: 'Tokyo Skytree', at: [35.71006, 139.8107], r: 60, plain: MAT.METAL, col: '#cdd3d8' },
  { name: 'Statue of Liberty', at: [40.68925, -74.04453], r: 60, over: 47.5, plain: MAT.STONE, col: '#b7aa8d', h: 93, size: 9, build: liberty, level: 6, flat: 36, edge: 40, on: 46.9, loggia: [33, 41, 7.65, 0, 0, -0.568], flood: 0.45 },
  { name: 'Christ the Redeemer', at: [-22.95192, -43.21049], r: 9, h: 38, size: 5.2, build: redeemer, peak: 704, flat: 16, bearing: 80, mat: MAT.STONE, flood: 0.7 },
  { name: 'One World Trade Center', at: [40.713, -74.01319], r: 46, h: 546, size: 31, build: freedom, turn: 0.477 },
  { name: 'Empire State Building', at: [40.74842, -73.98567], r: 60, over: 331, stone: '#b9ad95', strips: '#5a5c5e', h: 443, size: 8, build: mast, shiny: 1, turn: 0.508, flood: 0.6 },
  { name: 'Chrysler Building', at: [40.751602, -73.975333], r: 55, over: 201.5, stone: '#bdbab2', strips: '#55585b', bright: [199, '#b4babf'], h: 319, size: 11, build: crown, shiny: 1, turn: 0.49, flood: 0.12 },
  { name: 'Sydney Opera House', at: [-33.85678, 151.2153], r: 105, h: 67, size: 30, build: sails, level: 3.5, flat: 95, edge: 40, mat: MAT.STUCCO, flood: 0.3, podium: [-80.8, 108.2, -56, 5, -59, -10.4, -54.6, -29.2, -59.5, -30.2, -55.5, -48.5, -51.1, -50, -38.7, -52.5, -25.3, -52.5, -19.3, -52, -8.9, -49.5, -1, -46.6, 2, -27.7, -1.5, -27.2, 0, -12.8, 4.5, -11.8, 19.8, -31.7, 27.3, -30.7, 33.7, -29.2, 43.6, -25.2, 51.1, -20.3, 54.5, -16.3, 47.6, 12.5, 38.2, 25.4, 18.3, 107.7, 8.9, 105.7, 3, 128] },
  { name: 'Reynolds Building', at: [36.09873, -80.24388], r: 32, stone: '#bfb196' },
  { name: '100 North Main Street, Winston-Salem', at: [36.0954, -80.244], r: 40, stone: '#cfcac0', dome: [140, 18, 16.5, '#bdb9b0'] },
  { name: 'Burj Khalifa', at: [25.19714, 55.27411], r: 90, glass: '#7c8c98' },
  { name: 'Petronas Towers', at: [3.15785, 101.71165], r: 90, glass: '#8c979e' },
  { name: '432 Park Avenue', at: [40.7616, -73.97195], r: 24, from: 200, stone: '#d6d3cb', bay: 4.7 },
  { name: 'Woolworth Building', at: [40.71236, -74.00826], r: 36, from: 60, stone: '#cbbfa6' },
  // New York's best known towers of glass (the map does not say what they are of): from this height up
  ...[['One Manhattan Square', 40.7106, -73.9916, 34, 120, '#8b9ba6'], ['Bank of America Tower', 40.7554, -73.9848, 48, 150, '#93a4ae'], ['30 Hudson Yards', 40.754, -74.0007, 36, 150, '#8797a3'], ['One Vanderbilt', 40.7529, -73.9787, 42, 150, '#a3b0b6'], ['Central Park Tower', 40.7664, -73.9811, 36, 200, '#9fb0ba'], ['3 World Trade Center', 40.7109, -74.0116, 34, 100, '#93a5b0'], ['4 World Trade Center', 40.7104, -74.0121, 34, 100, '#a9bac4'], ['7 World Trade Center', 40.7134, -74.012, 40, 150, '#9fb2bd'], ['United Nations Secretariat', 40.7489, -73.9681, 50, 100, '#7f9a98']]
    .map(([name, lat, lon, r, from, glass]) => ({ name, at: [lat, lon], r, from, glass })),
].concat(SPANS);

const D = Math.PI / 180;
// those that touch a square (its column and row at zoom 14, its size in metres, the units it is measured in)
export function marksIn(x, y, wx, wz, E) {
  const out = [];
  for (const m of MARKS) {
    const u = (((m.at[1] + 180) / 360) * 16384 - x) * E, q = m.at[0] * D, v = (((1 - Math.log(Math.tan(q) + 1 / Math.cos(q)) / Math.PI) / 2) * 16384 - y) * E, r = (m.r / wx) * E;
    if (u > -r && u < E + r && v > -r && v < E + r) out.push({ m, u, v, r, mine: u >= 0 && u < E && v >= 0 && v < E });
  }
  return out;
}
export const within = (k, x, y) => Math.hypot(x - k.u, y - k.v) < k.r;
// The heights the ground is made from were measured from space, over the top of whatever stood there: a pyramid is a
// hill in them. Under those built here the ground is put back where it lies (`level`, metres above the sea).
const HILLS = MARKS.filter((m) => m.level || m.peak);
// And low ground where the heights themselves are wrong: next to high buildings and bridges single dots of them stand
// hundreds of metres up or down. South, north, west, east; what is higher than the fifth or below the sea becomes the sixth.
const SPIKES = [[35.612, 35.682, 139.757, 139.79, 9, 3],                                                                              // Tokyo's harbour
  [40.7333, 40.7382, -73.9635, -73.96, 20, 0], [40.7742, 40.7768, -73.9428, -73.9411, 20, 1], [40.7545, 40.7572, -73.9542, -73.9515, 20, 1],              // the East River
  [22.2915, 22.3, 114.1635, 114.191, 28, 5],                                                                                          // the tip of Kowloon
  [-33.8448, -33.837, 151.1925, 151.1956, 42, 10], [-33.8447, -33.8437, 151.2364, 151.2376, 20, 1], [-33.8726, -33.8706, 151.248, 151.2566, 40, 4], // Sydney's harbour
  [25.2336, 25.236, 55.2616, 55.264, 12, 1], [25.196, 25.2006, 55.235, 55.2385, 12, 1]];                                              // Dubai's shore
export function levelled(lat, lon, h) {
  if (h == null) return h;
  if (h > 9 || h < 0) for (const b of SPIKES) if (lat > b[0] && lat < b[1] && lon > b[2] && lon < b[3] && (h > b[4] || h < 0)) h = b[5];
  for (const m of HILLS) {
    const dz = (lat - m.at[0]) * 111000; if (dz > 400 || dz < -400) continue; const dx = (lon - m.at[1]) * 111320 * Math.cos(lat * D);
    if (m.peak) { const q = Math.max(Math.hypot(dx, dz) - m.flat, 0); h = Math.max(h, m.peak - (q * q * 1.25) / (q + 40)); continue; }
    const d = Math.max(Math.abs(dx), Math.abs(dz)) - (m.flat || m.half + 12); if (d < (m.edge || 260)) h = Math.min(h, m.level + Math.max(d, 0) * (m.edge ? 0.5 : 0.16));
  }
  return h;
}
