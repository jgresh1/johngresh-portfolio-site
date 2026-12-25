// bridges.js — the great bridges near the places the picker offers. The map draws a bridge as a line, and the ground
// shows its photograph lying on the water. These are built in the round: towers, cables or arch, the deck with its
// girders. Spans, heights and widths are the published ones; what lies between is made to look right from the air.
//
// A bridge is longer than a square of the map can hold (a corner may lie at most 1,310 m from the square's middle), so
// each is made in pieces of a few hundred metres, every one a landmark of its own (landmarks.js) at its own middle. All
// heights are above the sea, not above the ground under the piece (`sea`: city.js). facade.js leaves them out of the
// picture of the heights, which knows only the top of a thing and would take the air under the deck for solid: what an
// aircraft can hit of a bridge is listed by the same code that draws it (`solids`, for fly/touch.js).
import { SURF as S } from './solid.js?v=wf40';
import { C, MAT, COVER } from './regions.js?v=wf40';
import { bar as rod, away as face, paint as tint, clad, PLAIN } from './blocks.js?v=wf40';

const RAD = Math.PI / 180, EARTH = 111195;
// from, to: two places on its line (its middle is `mid`, or half way between them); main, side: the spans; top: the
// towers; deck: the road in the middle, end: the road at the ends of the side spans; ramp: how far it runs on over
// the land, down to `foot`; wide: the deck; truss: how deep the girders are; sheer: the cables' width as they are seen
const LIST = [
  { name: 'Brooklyn Bridge', from: [40.70229, -73.99201], to: [40.70915, -74.00063], main: 486, side: 284, top: 84, deck: 41, end: 27, ramp: 330, foot: 11, wide: 26, truss: 5, lines: [-12, -4, 4, 12], stays: 1, tower: 'stone', stone: '#a4937a', steel: '#a89a80', flood: 0.4 },
  { name: 'Manhattan Bridge', from: [40.6998, -73.98625], to: [40.71422, -73.99429], mid: [40.70706, -73.99030], main: 448, side: 221, top: 102, deck: 44, end: 33, ramp: 420, foot: 10, wide: 36, truss: 7.5, lines: [-16, -6, 6, 16], tower: 'steel', leg: [5.5, 9], bars: [0.62, 0.99], stone: '#a39c8c', steel: '#5f7f96', flood: 0.35 },
  { name: 'George Washington Bridge', from: [40.85309, -73.9603], to: [40.84993, -73.94356], mid: [40.8517, -73.9527], main: 1067, side: 190, top: 184, deck: 65, end: 60, ramp: 0, foot: 0, wide: 36, truss: 9, lines: [-16.5, -13.5, 13.5, 16.5], tower: 'steel', leg: [13, 17], bars: [0.55, 0.97], stone: '#a39c8c', steel: '#8b959a', flood: 0.35 },
  { name: 'Rainbow Bridge', from: [35.63764, 139.76018], to: [35.63562, 139.76606], main: 570, side: 114, top: 126, deck: 57, end: 52, ramp: 0, foot: 0, wide: 29, truss: 9, lines: [-14.5, 14.5], tower: '', stone: '#b9bab6', steel: '#d3d6d6', flood: 0.6 },
  { name: 'Golden Gate Bridge', from: [37.81401, -122.4779], to: [37.8255, -122.47924], main: 1280, side: 343, top: 227, deck: 75, end: 66, ramp: 0, foot: 0, wide: 27, truss: 7.6, lines: [-13.5, 13.5], tower: '', stone: '#a9a294', steel: '#b5402f', flood: 0.35 },
  { name: 'Sydney Harbour Bridge', from: [-33.85443, 151.20926], to: [-33.8499, 151.21209], main: 503, side: 30, top: 89, deck: 59, end: 58, ramp: 260, foot: 24, wide: 49, arch: [8, 116, 66, 134], lines: [-15, 15], tower: 'pylons', stone: '#a89b86', steel: '#6d7475', flood: 0.35 },
];

/* ------------------------------------------------------------------ one piece */
export function span(o, it, m, least) {
  const B = m.bridge, far = least >= 13, mid = least >= 6, w2 = B.wide / 2, half = B.main / 2, L = half + B.side, E = L + B.ramp, a = m.a, b = m.b;
  // what is of stone or concrete, with the grain of it (15: lit from below at night; 15 on the ground: see facade.js)
  // (X: nothing is drawn, the blocks and bars are only noted, by how far along the bridge, how high and how far to the side they are)
  const X = o.solid, bar = X ? X.bar : rod, away = X ? () => {} : face, paint = X ? (_, c, f) => f() : tint;
  const masonry = (g) => X ? g() : clad(o, { win: 15, gnd: 15, mat: MAT.STONE, fl: 4, top: m.h, seed: PLAIN, col: B.stone, roof: B.stone, trim: B.stone, accent: B.stone, lit: B.flood, cover: COVER.STONE }, g);
  // s along it, from its middle; y above the sea; v to its right
  const P = (s, y, v) => X ? [s, y, v] : [it.cx + (s - m.s) * B.dx - v * B.dz, y, it.cz + (s - m.s) * B.dz + v * B.dx], steel = C(B.steel), road = C('#4a4c4f'), thin = (w) => Math.max(w, least * 0.07, far ? 1.2 : 0);
  const road_ = (s) => { const q = Math.abs(s); return q <= L ? B.deck - (B.deck - B.end) * (q / L) ** 2 : B.end + (B.foot - B.end) * ((q - L) / Math.max(B.ramp, 1)); };
  // a block with six sides that follows the road: from s0 to s1, v0 to v1, between two heights at each end
  const block = (s0, s1, v0, v1, lo0, hi0, lo1, hi1, top = S.BLANK) => {
    if (X) { X.block(s0, s1, v0, v1, lo0, hi0, lo1, hi1); return; }
    const c = P((s0 + s1) / 2, (lo0 + hi0 + lo1 + hi1) / 4, (v0 + v1) / 2);
    away(o, [P(s0, hi0, v0), P(s1, hi1, v0), P(s1, hi1, v1), P(s0, hi0, v1)], top, c); away(o, [P(s0, lo0, v0), P(s1, lo1, v0), P(s1, lo1, v1), P(s0, lo0, v1)], S.BLANK, c);
    for (const v of [v0, v1]) away(o, [P(s0, lo0, v), P(s1, lo1, v), P(s1, hi1, v), P(s0, hi0, v)], S.BLANK, c); for (const [s, l, h] of [[s0, lo0, hi0], [s1, lo1, hi1]]) away(o, [P(s, l, v0), P(s, l, v1), P(s, h, v1), P(s, h, v0)], S.BLANK, c);
  };
  // cut to this piece, in steps
  const steps = (from, to, d, f) => { const p = Math.max(from, a), q = Math.min(to, b); if (q - p < 0.5) return; const n = Math.max(1, Math.round((q - p) / d)); for (let i = 0; i < n; i++) f(p + ((q - p) * i) / n, p + ((q - p) * (i + 1)) / n); };
  const here = (s) => s >= a && s < b;

  // --- the deck, and the girders under it
  steps(-L, L, far ? 60 : 20, (s0, s1) => {
    const y0 = road_(s0), y1 = road_(s1), t = far && B.truss ? B.truss * 0.6 : 1.6;
    paint(o, road, () => block(s0, s1, -w2 + 0.7, w2 - 0.7, y0 - t, y0, y1 - t, y1)); paint(o, steel, () => { for (const e of [-1, 1]) block(s0, s1, e * w2 - 0.35 * (e + 1), e * w2 - 0.35 * (e - 1), y0 - t - 0.2, y0 + 1.1, y1 - t - 0.2, y1 + 1.1); });
  });
  if (X && B.truss) steps(-L, L, 20, (s0, s1) => block(s0, s1, -w2, w2, road_(s0) - 2 - B.truss, road_(s0) - 1.6, road_(s1) - 2 - B.truss, road_(s1) - 1.6));
  else if (B.truss && !far) paint(o, steel, () => steps(-L, L, mid ? 20 : 10, (s0, s1) => {
    const y0 = road_(s0) - 1.6, y1 = road_(s1) - 1.6, d = B.truss, c = (s0 + s1) / 2;
    for (const e of [-1, 1]) { const v = e * (w2 - 0.6); bar(o, P(s0, y0 - d, v), P(s1, y1 - d, v), 0.9); bar(o, P(s0, y0, v), P(s0, y0 - d, v), 0.45); bar(o, P(s0, y0, v), P(c, (y0 + y1) / 2 - d, v), 0.45); bar(o, P(c, (y0 + y1) / 2 - d, v), P(s1, y1, v), 0.45); }
    if (!mid) bar(o, P(s0, y0 - d, -w2 + 0.6), P(s0, y0 - d, w2 - 0.6), 0.6);
  }));
  // --- on over the land: a row of arches in stone, lower and lower, and a wall where there is no room left under it
  for (const e of [-1, 1]) if (B.ramp) steps(e < 0 ? -E : L, e < 0 ? -L : E, 26, (s0, s1) => {
    const y0 = road_(s0), y1 = road_(s1), v = w2 * 0.8, c = P((s0 + s1) / 2, -50, 0), low = Math.min(y0, y1) < B.foot + 9;
    masonry(() => {
      if (low || far) block(s0, s1, -v, v, -4, y0 + 1, -4, y1 + 1);
      else {
        // two piers, and the round of the arch between them
        const N = mid ? 3 : 8, p = s0 + 3, q = s1 - 3, M = (p + q) / 2, R = (q - p) / 2, Y = (t) => y0 + (y1 - y0) * ((t - s0) / (s1 - s0)), h = (t) => Math.min(y0, y1) - 2.6 - R + Math.sqrt(Math.max(R * R - (t - M) ** 2, 0)), T = Array.from({ length: N + 1 }, (_, i) => M - R * Math.cos((Math.PI * i) / N));
        for (const [k, l] of [[s0, p], [q, s1]]) block(k, l, -v, v, -4, Y(k) + 1, -4, Y(l) + 1);
        for (let i = 0; i < N; i++) { const t0 = T[i], t1 = T[i + 1]; if (X) X.block(t0, t1, -v, v, h(t0), Y(t0) + 1, h(t1), Y(t1) + 1); for (const k of [-v, v]) away(o, [P(t0, h(t0), k), P(t1, h(t1), k), P(t1, Y(t1) + 1, k), P(t0, Y(t0) + 1, k)], S.BLANK, P(M, y0 - 5, 0)); away(o, [P(t0, h(t0), -v), P(t1, h(t1), -v), P(t1, h(t1), v), P(t0, h(t0), v)], S.BLANK, P(M, Y(M) + 60, 0)); }
      }
    });
    paint(o, road, () => away(o, [P(s0, y0 + 1.06, 0.8 - v), P(s1, y1 + 1.06, 0.8 - v), P(s1, y1 + 1.06, v - 0.8), P(s0, y0 + 1.06, v - 0.8)], S.BLANK, c));
  });

  if (B.arch) {
    // --- two arches of steel lattice; the road hangs in them in the middle and stands on them at the ends
    const [y0, y1, z0, z1] = B.arch, low = (s) => y0 + (y1 - y0) * (1 - (s / half) ** 2), up = (s) => z0 + (z1 - z0) * (1 - Math.abs(s / half) ** 2.1), n = far ? 14 : 28, d = B.main / n;
    paint(o, steel, () => { for (let i = 0; i < n; i++) {
      const s0 = -half + i * d, s1 = s0 + d; if (!here((s0 + s1) / 2)) continue; const left = i < n / 2;
      for (const v of B.lines) {
        bar(o, P(s0, low(s0), v), P(s1, low(s1), v), thin(2.4)); bar(o, P(s0, up(s0), v), P(s1, up(s1), v), thin(2.0)); bar(o, P(s0, low(s0), v), P(s0, up(s0), v), thin(1.1));
        bar(o, left ? P(s0, up(s0), v) : P(s0, low(s0), v), left ? P(s1, low(s1), v) : P(s1, up(s1), v), thin(1.1));
        // the hangers and the posts
        const y = road_(s0), l = low(s0); if (i && Math.abs(l - y) > 3) bar(o, P(s0, l, v), P(s0, y, v), thin(l > y ? 0.7 : 1.2));
      }
      if (!mid) { const [p, q] = B.lines; bar(o, P(s0, up(s0), p), P(s0, up(s0), q), 0.9); bar(o, P(s0, up(s0), p), P(s1, up(s1), q), 0.6); if (low(s0) > road_(s0) + 9 || low(s0) < road_(s0) - 6) { bar(o, P(s0, low(s0), p), P(s0, low(s0), q), 0.9); bar(o, P(s0, low(s0), p), P(s1, low(s1), q), 0.6); } }
    } if (here(half - 1)) for (const v of B.lines) bar(o, P(half, low(half), v), P(half, up(half), v), thin(1.4)); });
  } else {
    // --- the cables, and what hangs on them
    const deep = road_(0) + 3, cable = (s) => { const q = Math.abs(s); if (q <= half) return deep + (B.top - 1 - deep) * (q / half) ** 2; const t = (q - half) / B.side, end = road_(L) + 1; return B.top - 1 + (end - B.top + 1) * t - 4 * t * (1 - t) * B.side * 0.035; };
    paint(o, B.tower === 'stone' ? C('#8f8b82') : steel, () => {
      for (const v of B.lines) { for (const [p, q] of [[-L, -half], [-half, half], [half, L]]) steps(p, q, far ? 40 : 16, (s0, s1) => bar(o, P(s0, cable(s0), v), P(s1, cable(s1), v), thin(0.75)));
        if (mid) continue; const gap = 13; for (let s = Math.ceil(Math.max(a, -L + 4) / gap) * gap; s < Math.min(b, L - 4); s += gap) { const y = road_(s) + 0.6, c = cable(s); if (c > y + 1) bar(o, P(s, y, v), P(s, c, v), 0.2); }
        // (Brooklyn: more of them fan out from the head of each tower)
        if (B.stays) for (const t of [-half, half]) for (let k = 1; k <= 12; k++) for (const e of [-1, 1]) { const s = t + e * k * 9.5; if (here(t)) bar(o, P(t + e * 3, B.top - 3, v), P(s, road_(s) + 0.6, v), 0.16); } }
    });
    for (const t of [-half, half]) if (here(t) && B.tower === 'steel') paint(o, steel, () => {
      const [l0, l1] = B.leg, y0 = road_(t); for (const v of [-w2 + 1, w2 - 1]) { block(t - l1 / 2, t + l1 / 2, v - l0 / 2, v + l0 / 2, 4, y0, 4, y0); block(t - l1 * 0.4, t + l1 * 0.4, v - l0 * 0.42, v + l0 * 0.42, y0, B.top, y0, B.top); masonry(() => block(t - l1, t + l1, v - l0 * 1.3, v + l0 * 1.3, -8, 5, -8, 5)); }
      for (const v of [-6, 6]) block(t - l1 * 0.32, t + l1 * 0.32, v - 1.6, v + 1.6, 4, B.top - 5, 4, B.top - 5);
      for (const f of B.bars) { const y = f > 0.9 ? B.top - 3 : B.top * f; block(t - l1 * 0.3, t + l1 * 0.3, -w2 + 1, w2 - 1, y - 2.4, y + 2.4, y - 2.4, y + 2.4); }
      if (!mid) for (const [p, q] of [[y0 + 3, B.top * 0.62], [B.top * 0.62 + 2, B.top - 6]]) for (const [u, v] of [[-w2 + 3, -7], [7, w2 - 3]]) { bar(o, P(t, p, u), P(t, q, v), 0.9); bar(o, P(t, q, u), P(t, p, v), 0.9); }
      for (const v of [-w2 + 1, w2 - 1]) block(t - l1 * 0.3, t + l1 * 0.3, v - 1.6, v + 1.6, B.top, B.top + 2.6, B.top, B.top + 2.6);
    });
    // Brooklyn's towers: granite, two pointed gateways, a heavy top
    for (const t of [-half, half]) if (here(t) && B.tower === 'stone') masonry(() => {
      const y0 = road_(t) - 2, W = 20.5, T = 7.6, open = 5.15, mids = [-8.7, 8.7], spring = 62, peak = 72.5; block(t - 9, t + 9, -W - 1, W + 1, -8, y0, -8, y0);
      for (const [p, q] of [[-W, mids[0] - open], [mids[0] + open, mids[1] - open], [mids[1] + open, W]]) block(t - T, t + T, p, q, y0, spring, y0, spring);
      // over the gates the stone closes in two arcs that meet in a point
      const n = far ? 3 : 8; for (const c of mids) for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const u0 = open * (1 - i / n), u1 = open * (1 - (i + 1) / n), h = (u) => spring + (peak - spring) * Math.sqrt(Math.max(1 - (u / open) ** 1.7, 0)); const M = P(t, 90, c), v0 = c + e * u0, v1 = c + e * u1; if (X) { const l = (h(u0) + h(u1)) / 2; X.block(t - T, t + T, v0, v1, l, peak + 1, l, peak + 1); }
        for (const k of [-T, T]) away(o, [P(t + k, h(u0), v0), P(t + k, h(u1), v1), P(t + k, peak + 1, v1), P(t + k, peak + 1, v0)], S.BLANK, P(t, 70, c)); away(o, [P(t - T, h(u0), v0), P(t + T, h(u0), v0), P(t + T, h(u1), v1), P(t - T, h(u1), v1)], S.BLANK, M); }
      for (const [p, q] of [[-W, mids[0] - open], [mids[0] + open, mids[1] - open], [mids[1] + open, W]]) block(t - T, t + T, p, q, spring, peak + 1, spring, peak + 1);
      block(t - T, t + T, -W, W, peak + 1, B.top - 3, peak + 1, B.top - 3); block(t - T - 1.2, t + T + 1.2, -W - 1.2, W + 1.2, B.top - 3, B.top, B.top - 3, B.top);
    });
    for (const e of [-1, 1]) if (here(e * (L + 0.1)) || here(e * (L - 0.1))) { const s = e * (L + 7), y = road_(L); if (here(s) || !B.ramp) masonry(() => block(s - 12, s + 12, -w2 - 2, w2 + 2, -6, y - 0.4, -6, y - 0.4)); }
  }
  // Sydney's four towers of granite, which carry nothing
  if (B.tower === 'pylons') for (const e of [-1, 1]) { const t = e * (half + 14); if (here(t)) masonry(() => { const y = road_(t); block(t - 13.5, t + 13.5, -w2 - 5, w2 + 5, -6, y - 1.7, -6, y - 1.7); for (const v of [-w2 - 0.5, w2 + 0.5]) { block(t - 9, t + 9, v - 5, v + 5, y - 2, 76, y - 2, 76); block(t - 7.8, t + 7.8, v - 4.1, v + 4.1, 76, B.top - 2, 76, B.top - 2); block(t - 8.6, t + 8.6, v - 4.9, v + 4.9, B.top - 2, B.top, B.top - 2, B.top); } }); }
}

/* ------------------------------------------------------------------ and all of them, as landmarks */
export const SPANS = LIST.flatMap((B) => {
  const k = Math.cos(B.from[0] * RAD), east = (B.to[1] - B.from[1]) * EARTH * k, north = (B.to[0] - B.from[0]) * EARTH, l = Math.hypot(east, north), mid = B.mid || [(B.from[0] + B.to[0]) / 2, (B.from[1] + B.to[1]) / 2];
  B.dx = east / l; B.dz = -north / l;
  const E = B.main / 2 + B.side + B.ramp, n = Math.ceil((2 * E) / 430), out = [];
  for (let i = 0; i < n; i++) {
    const a = -E + (2 * E * i) / n, b = -E + (2 * E * (i + 1)) / n, s = (a + b) / 2;
    out.push({ name: B.name, at: [mid[0] - (s * B.dz) / EARTH, mid[1] + (s * B.dx) / EARTH / k], r: 3, h: Math.max(B.top, B.arch ? B.arch[3] : 0), size: 9, build: span, bridge: B, a, b, s, sea: true, mat: MAT.METAL, flood: B.flood });
  }
  // (the map's own blocks where the towers stand make room for these)
  if (B.tower) for (const e of [-1, 1]) { const s = e * (B.main / 2 + (B.arch ? 14 : 0)); out.push({ name: B.name, at: [mid[0] - (s * B.dz) / EARTH, mid[1] + (s * B.dx) / EARTH / k], r: B.arch ? 42 : 27, clear: true }); }
  return out;
});

// Each bridge once, as what can be hit: blocks (from s0 to s1 along it, v0 to v1 across, with the heights of the under and
// the upper side at both ends) and bars (two ends and a width), sorted into stretches of STRETCH metres along it. Heights are above the sea.
export const STRETCH = 20;
let made = null;
export const solids = () => (made ||= [...new Set(SPANS.map((m) => m.bridge).filter(Boolean))].map((B) => {
  const own = SPANS.filter((m) => m.bridge === B), E = B.main / 2 + B.side + B.ramp + 40, n = Math.ceil((2 * E) / STRETCH), rows = Array.from({ length: n }, () => ({ blocks: [], bars: [] })); let low = 1e9, high = -1e9, wide = 0;
  const into = (kind, a, b, x) => { for (let i = Math.max(Math.floor((Math.min(a, b) + E - 2) / STRETCH), 0); i <= Math.min(Math.floor((Math.max(a, b) + E + 2) / STRETCH), n - 1); i++) rows[i][kind].push(x); };
  own.forEach((m, piece) => span({ solid: {
    block(s0, s1, v0, v1, lo0, hi0, lo1, hi1) { const x = { s0, s1, v0: Math.min(v0, v1), v1: Math.max(v0, v1), lo0, hi0, lo1, hi1, piece }; low = Math.min(low, lo0, lo1); high = Math.max(high, hi0, hi1); wide = Math.max(wide, Math.abs(v0), Math.abs(v1)); into('blocks', s0, s1, x); },
    bar(_, p, q, w) { high = Math.max(high, p[1], q[1]); wide = Math.max(wide, Math.abs(p[2]), Math.abs(q[2])); into('bars', p[0], q[0], { p, q, r: w / 2, piece }); },
  } }, { cx: 0, cz: 0 }, m, 0));
  const k = Math.cos(B.from[0] * RAD), mid = B.mid || [(B.from[0] + B.to[0]) / 2, (B.from[1] + B.to[1]) / 2];
  return { name: B.name, B, E, low, high, wide, rows, pieces: own.map((m) => m.at),
    // a place on Earth, as metres along the bridge and to its right
    along: (lat, lon) => { const e = (lon - mid[1]) * EARTH * k, s = (mid[0] - lat) * EARTH; return [e * B.dx + s * B.dz, s * B.dx - e * B.dz]; } };
}));
