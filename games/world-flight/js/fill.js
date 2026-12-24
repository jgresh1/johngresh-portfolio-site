// fill.js — buildings where the map has none. Runs in the map worker. NOTHING HERE IS MAPPED: these are likely
// buildings, put where the photograph shows a built-up place and the map has streets or land but hardly an outline
// (much of South Asia, Africa, China and Latin America, and towns nobody has drawn yet). shapes.js gets them as extra
// outlines marked `made`, and the page can leave them out (?fill=0).
//
// Two steps:
//   survey   how likely each patch of about thirty metres is to be built on, and how densely: from the photograph
//            (how busy it is, how green, how bright) and the map (streets, what the land is used for)
//   plots    houses, blocks and sheds in rows along the streets, then behind them, of the sizes and gaps usual in
//            that part of the world, wherever a patch is likely, nothing stands and no road, runway or water is
import { ih, area2, clamp, lerp } from './plan.js?v=wf23';

const N = 64;                                   // patches along a square's side
const G = 512;                                  // dots of the photograph the survey reads, along a side
const F = 1024;                                 // dots of the plan of what is taken, along a side

// paint the inside of a polygon (tile units, E wide) on an n x n plan
export function paint(plan, n, rings, E, v = 1) {
  const k = n / E; const X = [], at = (y) => clamp(Math.ceil(y * k - 0.5), 0, n);
  // (one feature of the map can be hundreds of buildings: each outline is painted by itself, with the holes that follow it)
  for (let q = 0; q < rings.length; ) {
    let e = q + 1; while (e < rings.length && area2(rings[e]) < 0) e++;
    let y0 = 1e9, y1 = -1e9; for (let i = 1; i < rings[q].length; i += 2) { const y = rings[q][i]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    for (let y = at(y0), z = at(y1); y < z; y++) line(rings, q, e, y); q = e;
  }
  function line(rings, from, to, y) {
    X.length = 0; const Y = (y + 0.5) / k;
    for (let c = from; c < to; c++) for (let r = rings[c], i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const a = r[j + 1], b = r[i + 1]; if ((a > Y) !== (b > Y)) X.push(r[j] + ((Y - a) / (b - a)) * (r[i] - r[j])); }
    X.sort((a, b) => a - b); for (let q = 0; q + 1 < X.length; q += 2) { const a = Math.max(Math.ceil(X[q] * k - 0.5), 0), b = Math.min(Math.floor(X[q + 1] * k - 0.5), n - 1); for (let x = a; x <= b; x++) plan[y * n + x] = v; }
  }
}
// and a line of some width
function brush(plan, n, r, E, wide, v = 1) {
  const k = n / E, h = (wide * k) / 2;
  for (let i = 0; i + 3 < r.length; i += 2) {
    const ax = r[i] * k, ay = r[i + 1] * k, dx = r[i + 2] * k - ax, dy = r[i + 3] * k - ay, l2 = dx * dx + dy * dy || 1e-9;
    const x0 = Math.max(Math.floor(Math.min(ax, ax + dx) - h - 1), 0), x1 = Math.min(Math.ceil(Math.max(ax, ax + dx) + h), n - 1), y0 = Math.max(Math.floor(Math.min(ay, ay + dy) - h - 1), 0), y1 = Math.min(Math.ceil(Math.max(ay, ay + dy) + h), n - 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5 - ax, py = y + 0.5 - ay, t = clamp((px * dx + py * dy) / l2, 0, 1), ex = px - dx * t, ey = py - dy * t; if (ex * ex + ey * ey <= h * h) plan[y * n + x] = v; }
  }
}

// metres from kerb to kerb, by the class of the street
const WIDTH = { motorway: 26, trunk: 20, primary: 15, secondary: 12, tertiary: 9.5, minor: 7, service: 4.5, busway: 7, raceway: 12, track: 3.5, path: 2.4, rail: 9, transit: 9, motorway_construction: 26 };
const STREET = /^(primary|secondary|tertiary|minor|service)$/, TOWN = /^(residential|commercial|industrial|retail)$/;

// Does this square need it at all? 1: streets or built-up land with hardly an outline on them. 2 (only in the parts of
// the world where whole villages are missing from the map, streets and all): next to nothing on it, so that the
// photograph alone has to say.
export function sparse(feats, E, wx, lone = false) {
  const m = wx / E; let built = 0, len = 0, land = 0;
  for (const f of feats.building || []) if (f.type === 3) for (const r of f.rings) built += area2(r) / 2;
  for (const f of feats.transportation || []) if (f.type === 2 && STREET.test(f.props.class) && f.props.brunnel !== 'tunnel') for (const r of f.rings) for (let i = 0; i + 3 < r.length; i += 2) len += Math.hypot(r[i + 2] - r[i], r[i + 3] - r[i + 1]) * (f.props.class === 'service' ? 0.4 : 1);
  for (const f of feats.landuse || []) if (f.type === 3 && TOWN.test(f.props.class)) for (const r of f.rings) land += area2(r) / 2;
  built *= m * m; len *= m; land *= m * m;
  // (a square is some two to six square kilometres; a town has ten to twenty kilometres of street in each)
  if ((len > 1500 || land > 20000 || (feats.place || []).some((f) => /village|hamlet|town|suburb|city|quarter|neighbourhood/.test(f.props.class || ''))) && built < Math.max(len * 10.5, 9000)) return 1;
  return lone && built < 1500 && len < 6000 ? 2 : 0;
}
// (the high plateau of Tibet is left out: its gravel looks like a village from above)
export const lonely = (R, lat, lon) => /^(china|india|seasia|sahel|africa|desert)$/.test(R.like || R.name) && !(lat > 28.5 && lat < 37.5 && lon > 78 && lon < 99);

// What is known of each patch. d: the photograph under the square, RGBA (or RGB with `step` 3), W dots along a side.
export function survey(feats, E, wx, wz, d, W, step = 4) {
  const L = new Float32Array(G * G), veg = new Uint8Array(G * G), s = W / G, C = N * N, c8 = G / N;
  const f = { lum: new Float32Array(C), dev: new Float32Array(C), busy: new Float32Array(C), veg: new Float32Array(C), sat: new Float32Array(C), blue: new Float32Array(C), town: new Float32Array(C), road: new Float32Array(C), work: new Float32Array(C), none: new Float32Array(C), had: new Float32Array(C), comb: null };
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    let r = 0, g = 0, b = 0, n = 0; for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) { const q = ((y * s + v) * W + x * s + u) * step; r += d[q]; g += d[q + 1]; b += d[q + 2]; n++; }
    r /= n; g /= n; b /= n; const i = y * G + x, c = Math.floor(y / c8) * N + Math.floor(x / c8), l = (r * 0.3 + g * 0.59 + b * 0.11) / 255; L[i] = l;
    if (g > r + 3 && g > b + 6) { veg[i] = 1; f.veg[c]++; } f.lum[c] += l; f.sat[c] += (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b, 20); f.blue[c] += (b - r) / 255;
  }
  // comb: how far all edges in a patch run one way (0 to 1): terraced hills and rows of greenhouses do, streets of houses do not
  const p2 = new Float32Array(C), q2 = new Float32Array(C), s2 = new Float32Array(C);
  for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) { const i = y * G + x, c = Math.floor(y / c8) * N + Math.floor(x / c8), gx = L[i + 1] - L[i - 1], gy = L[i + G] - L[i - G]; f.busy[c] += Math.abs(gx) + Math.abs(gy); f.dev[c] += L[i] * L[i]; p2[c] += gx * gx - gy * gy; q2[c] += 2 * gx * gy; s2[c] += gx * gx + gy * gy; }
  f.comb = around(p2.map((v, c) => Math.hypot(v, q2[c]) / (s2[c] + 2e-5)), 2);
  const k = 1 / (c8 * c8); for (let c = 0; c < C; c++) { f.lum[c] *= k; f.sat[c] *= k; f.blue[c] *= k; f.veg[c] *= k; f.busy[c] = (f.busy[c] * k) / (f.lum[c] + 0.12); f.dev[c] = Math.sqrt(Math.max(f.dev[c] * k - f.lum[c] ** 2, 0)) / (f.lum[c] + 0.12); }
  const m = wx / E, map = new Uint8Array(F * F), q = F / N, tally = (to) => { for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) if (map[y * F + x]) to[Math.floor(y / q) * N + Math.floor(x / q)] += 1 / (q * q); map.fill(0); };
  for (const p of feats.building || []) if (p.type === 3) paint(map, F, p.rings, E); tally(f.had);
  for (const p of feats.landuse || []) if (p.type === 3 && TOWN.test(p.props.class)) paint(map, F, p.rings, E); tally(f.town);
  for (const p of feats.landuse || []) if (p.type === 3 && /^(industrial|retail|commercial)$/.test(p.props.class)) paint(map, F, p.rings, E); tally(f.work);
  for (const p of feats.water || []) if (p.type === 3) paint(map, F, p.rings, E);
  for (const p of feats.landcover || []) if (p.type === 3 && /^(wood|forest|sand|ice|wetland|farmland)$/.test(p.props.class)) paint(map, F, p.rings, E);
  for (const p of feats.landuse || []) if (p.type === 3 && /^(cemetery|pitch|track|playground|stadium|railway|military|quarry|zoo|theme_park)$/.test(p.props.class)) paint(map, F, p.rings, E);
  for (const p of feats.aeroway || []) if (p.type === 3) paint(map, F, p.rings, E); tally(f.none);
  for (const p of feats.transportation || []) if (p.type === 2 && STREET.test(p.props.class) && p.props.brunnel !== 'tunnel') for (const r of p.rings) for (let i = 0; i + 3 < r.length; i += 2) {
    const l = Math.hypot(r[i + 2] - r[i], r[i + 3] - r[i + 1]), n = Math.max(1, Math.ceil(l / (E / N / 2))); for (let t = 0; t < n; t++) { const x = Math.floor(((r[i] + ((r[i + 2] - r[i]) * (t + 0.5)) / n) / E) * N), y = Math.floor(((r[i + 1] + ((r[i + 3] - r[i + 1]) * (t + 0.5)) / n) / E) * N); if (x >= 0 && y >= 0 && x < N && y < N) f.road[y * N + x] += (l * m) / n; }
  }
  return f;
}
// the mean over the patches round about, `r` patches each way
export function around(a, r) {
  const o = new Float32Array(N * N), S = new Float64Array((N + 1) * (N + 1));
  for (let y = 0; y < N; y++) { let s = 0; for (let x = 0; x < N; x++) { s += a[y * N + x]; S[(y + 1) * (N + 1) + x + 1] = S[y * (N + 1) + x + 1] + s; } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const x0 = Math.max(x - r, 0), x1 = Math.min(x + r + 1, N), y0 = Math.max(y - r, 0), y1 = Math.min(y + r + 1, N); o[y * N + x] = Math.max(S[y1 * (N + 1) + x1] - S[y0 * (N + 1) + x1] - S[y1 * (N + 1) + x0] + S[y0 * (N + 1) + x0], 0) / ((x1 - x0) * (y1 - y0)); }
  return o;
}
// the numbers the two estimates are made from, one row for each patch
export function rows(f, cellM) {
  const B1 = around(f.busy, 1), B4 = around(f.busy, 4), V1 = around(f.veg, 1), V4 = around(f.veg, 4), D1 = around(f.dev, 1), T2 = around(f.town, 2), R1 = around(f.road, 1), R4 = around(f.road, 4), L4 = around(f.lum, 4), S2 = around(f.sat, 2), u2 = around(f.blue, 2), n = f.lum.length, X = [];
  for (let c = 0; c < n; c++) { const r1 = Math.min((R1[c] / cellM) * 1.0, 3), r4 = Math.min(R4[c] / cellM, 2.5), b1 = Math.min(B1[c], 0.6), b4 = Math.min(B4[c], 0.6); X.push([1, b1 * 4, b4 * 4, Math.min(f.busy[c], 0.7) * 3, V1[c], V4[c], D1[c] * 3, T2[c], r1, r4, Math.sqrt(r4), (f.lum[c] - L4[c]) * 4, L4[c] * 2, S2[c] * 2, u2[c] * 5, b1 * r1 * 2, b4 * V4[c] * 4, b1 * b1 * 6]); }
  return X;
}

// Fitted to 25 squares of cities, suburbs, villages and fields round the world for which fuller footprints could be
// looked at (Overture Maps, once, for this; the game does not use them). Judged on squares left out of the fit, among
// those with few buildings mapped: 95 of 100 built-up patches found, 76 of 100 patches marked really built on.
const BUILT = [-0.42, 0.53, -0.75, 1.41, -1.65, -1.45, -0.41, 0.32, 0.18, 0.60, 2.11, 0.86, -1.04, -0.90, 0.13, -1.03, 0.64, 0.48];
const COVER = [-0.90, 0.09, -0.34, 0.38, -1.01, -1.26, 0.36, 0.40, 0.21, 0.18, 1.34, 0.70, -1.30, -0.63, 0.22, -0.80, 0.77, 0.23];
const sig = (w, x) => { let v = 0; for (let i = 0; i < w.length; i++) v += w[i] * x[i]; return 1 / (1 + Math.exp(-v)); };

// The same from the photograph alone, for villages of which the map does not even know the streets. Fitted to those
// squares and 38 more of open country (deserts, mountains, forests, fields, well drawn villages). Judged on squares left
// out: among two Chinese ones, marked by hand, 93 and 98 of 100 patches called built on were, and about half of the
// village was found; of seventeen empty places outside North America none but the Alps and Tibet had a false one.
const ALONE = [-1.42, 1.22, 0.91, 1.2, -1.14, -0.7, -0.02, 0.1, 0.74, 0.57, -1.07, -3.03, 0.07, -0.34, -0.3, -0.03];
function alone(f, R) {
  const B1 = around(f.busy, 1), B4 = around(f.busy, 4), B9 = around(f.busy, 10), V1 = around(f.veg, 1), V4 = around(f.veg, 4), D1 = around(f.dev, 1), D3 = around(f.dev, 3), L4 = around(f.lum, 4), L9 = around(f.lum, 10), S2 = around(f.sat, 2), u2 = around(f.blue, 2), p = new Float32Array(N * N);
  for (let c = 0; c < N * N; c++) { const b1 = Math.min(B1[c], 0.6), b4 = Math.min(B4[c], 0.6); p[c] = f.none[c] < 0.6 ? sig(ALONE, [1, b1 * 4, b4 * 4, Math.min(f.busy[c], 0.7) * 3, V1[c], V4[c], D1[c] * 3, D3[c] * 3, (f.lum[c] - L4[c]) * 4, (L4[c] - L9[c]) * 4, L4[c] * 2, S2[c] * 2, u2[c] * 5, b4 * V4[c] * 4, b1 * b1 * 6, (b4 - Math.min(B9[c], 0.6)) * 8]) : 0; }
  // from the patches that are sure outwards over the likely ones; a few likely ones by themselves are a rock or a barn
  const q = around(p, 1), G4 = R.name === 'china' ? around(f.veg, 2) : null;
  // (the brick and concrete villages of the Chinese plains, pale with dust, hardly stand out by themselves; amid green
  // fields they do: not green, and busier than what lies round them)
  if (G4) { let green = 0; for (const v of f.veg) green += v / (N * N); if (green > 0.45) for (let c = 0; c < N * N; c++) if (G4[c] < 0.45 && q[c] > 0.13 && B4[c] > B9[c] * 1.12 && f.none[c] < 0.6) q[c] = Math.max(q[c], 0.41 + (q[c] - 0.12) * 2.6); }
  const o = new Uint8Array(N * N), seen = new Uint8Array(N * N); let no = 0;
  for (let i = 0; i < q.length; i++) {
    if (seen[i] || q[i] <= 0.4) continue; const l = [i]; seen[i] = 1; let sure = 0;
    for (let k = 0; k < l.length; k++) { const c = l[k], x = c % N, y = Math.floor(c / N); if (q[c] > 0.6) sure++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, d = Y * N + X; if (X >= 0 && Y >= 0 && X < N && Y < N && !seen[d] && q[d] > 0.4) { seen[d] = 1; l.push(d); } } }
    if (sure >= 5) { no = (no % 250) + 1; for (const c of l) o[c] = no; }
  }
  return o;                                                                                   // 0, or the number of the village
}

// Terraced hills. Seen from above their steps are as busy and as pale as a village, and no survey by patches keeps the
// two apart. But the steps are streaks, dot beside dot running the same way, and they bend with the hill, where the rows
// of a ploughed plain are straight to the edge of the field. In such a square a house needs grey roofs under it: small dots brighter than what lies round
// them and not brown like the soil, many together, and no streak. Better no house than one on a field.
// null where the square is not of that kind, else for each of the G x G dots whether a house may stand there.
export function terraced(d, W, step) {
  const s = W / G, n = G * G, l = new Float32Array(n), grey = new Uint8Array(n);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let r = 0, g = 0, b = 0; for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) { const q = ((y * s + v) * W + x * s + u) * step; r += d[q]; g += d[q + 1]; b += d[q + 2]; } const k = 1 / (s * s), i = y * G + x; l[i] = (r * 0.3 + g * 0.59 + b * 0.11) * k; grey[i] = (g - b) * k < 0.13 * Math.max(l[i], 20) && (g - r) * k < 4 ? 1 : 0; }
  const xx = new Float32Array(n), xy = new Float32Array(n), e = new Float32Array(n);
  for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) { const i = y * G + x, a = l[i + 1] - l[i - 1], b = l[i + G] - l[i - G]; xx[i] = a * a - b * b; xy[i] = 2 * a * b; e[i] = a * a + b * b; }
  const A = mean(xx, 6), B = mean(xy, 6), S = mean(e, 6), M = mean(l, 6), co = new Float32Array(n), way = new Float32Array(n).fill(9); let on = 0, all = 0, bent = 0;
  for (let i = 0; i < n; i++) { const h = Math.hypot(A[i], B[i]); co[i] = h / (S[i] + 1); if (co[i] > 0.5 && S[i] > 150) { on++; way[i] = Math.atan2(B[i], A[i]) / 2; } }
  if (on < n * 0.3) return null;
  for (let y = 0; y < G - 14; y += 2) for (let x = 0; x < G - 14; x += 2) { const i = y * G + x; if (way[i] < 9) for (const j of [i + 14, i + 14 * G]) if (way[j] < 9) { const a = Math.abs(way[i] - way[j]), b = Math.min(a, Math.PI - a); all++; if (b > 0.14 && b < 0.44) bent++; } }
  if (bent < all * 0.3) return null;                 // (a third of them and more on the hills this was tried on, a quarter at most on plains)
  const roof = mean(Float32Array.from(l, (v, i) => (v > M[i] + 6 && grey[i] ? 1 : 0)), 5); return Uint8Array.from(roof, (v, i) => (v > 0.13 && co[i] < 0.42 ? 1 : 0));
}
// the mean over the dots round about, `r` each way
function mean(a, r) {
  const o = new Float32Array(G * G), t = new Float32Array(G * G);
  for (let y = 0; y < G; y++) { let s = 0; const q = y * G; for (let x = -r; x < G; x++) { if (x + r < G) s += a[q + x + r]; if (x - r - 1 >= 0) s -= a[q + x - r - 1]; if (x >= 0) t[q + x] = s / (Math.min(x + r, G - 1) - Math.max(x - r, 0) + 1); } }
  for (let x = 0; x < G; x++) { let s = 0; for (let y = -r; y < G; y++) { if (y + r < G) s += t[(y + r) * G + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * G + x]; if (y >= 0) o[y * G + x] = s / (Math.min(y + r, G - 1) - Math.max(y - r, 0) + 1); } }
  return o;
}

// The usual plot, by part of the world: how wide and deep a house is, the gap to the next one, how far it stands back
// from the street, and the yard behind (metres). `row`: how many stand wall to wall.
const PLOT = {
  usa: { w: [11, 17], d: [8, 12], gap: [5, 11], back: [6, 10], yard: [14, 24], row: 0 }, uswest: { w: [12, 18], d: [10, 15], gap: [3, 5], back: [5, 8], yard: [9, 15], row: 0 },
  latin: { w: [6, 11], d: [9, 16], gap: [0.5, 2], back: [0.5, 2], yard: [2, 6], row: 0.7 }, andes: { w: [7, 12], d: [10, 18], gap: [0.3, 1], back: [0.3, 1.5], yard: [1, 4], row: 0.85 },
  levant: { w: [10, 18], d: [10, 17], gap: [0.5, 3], back: [0.5, 2], yard: [1.5, 5], row: 0.6 }, desert: { w: [10, 18], d: [11, 18], gap: [0.3, 2], back: [0.3, 1.5], yard: [0.8, 4], row: 0.75 }, india: { w: [7, 13], d: [8, 14], gap: [0.5, 2], back: [0.5, 2], yard: [1, 5], row: 0.55 },
  china: { w: [10, 15], d: [8, 11], gap: [0.8, 4], back: [1, 3], yard: [4, 8], row: 0.4 }, seasia: { w: [7, 11], d: [9, 14], gap: [0.8, 3], back: [1.5, 3], yard: [2, 6], row: 0.35 },
  africa: { w: [8, 13], d: [7, 11], gap: [2, 6], back: [2, 4], yard: [3, 7], row: 0.1 }, sahel: { w: [9, 16], d: [6, 9], gap: [1, 4], back: [1, 2.5], yard: [3, 7], row: 0.3 },
  japan: { w: [8, 11], d: [8, 11], gap: [0.8, 1.6], back: [0.8, 2], yard: [1.5, 4], row: 0 }, aus: { w: [13, 18], d: [11, 16], gap: [2, 4], back: [5, 7.5], yard: [8, 13], row: 0 },
  world: { w: [9, 14], d: [8, 11], gap: [3, 8], back: [3, 6], yard: [7, 14], row: 0.15 },
};

// The likely buildings of one square, as outlines in the map's own form, each marked `made`.
//   where: { x, y } the square's column and row (its own lots are drawn from that); R: the region's rules (regions.js)
//   lone: in this part of the world whole villages are missing from the map; only: the map knows nothing here (sparse() said 2)
export function fill(feats, E, wx, wz, photo, where, R, step = 4, lone = false, only = false) {
  const f = survey(feats, E, wx, wz, photo.d, photo.W, step), X = only ? null : rows(f, wx / N), C = N * N, m = wx / E, u = E / F, out = [];
  const built = new Float32Array(C), cover = new Float32Array(C), town = lone ? alone(f, R) : null; if (!only) for (let c = 0; c < C; c++) if (f.none[c] < 0.6) { built[c] = sig(BUILT, X[c]); cover[c] = built[c] > 0.5 ? sig(COVER, X[c]) : 0; }
  let has = 0, hope = 0; for (let c = 0; c < C; c++) { has += f.had[c]; hope += cover[c]; }
  const tight = /^(india|latin|africa|seasia)$/.test(R.like || R.name), some = !only && has > hope * 0.37;                // some: the street estimate says that somebody has drawn this square
  if (lone) for (let c = 0; c < C; c++) if (f.comb[c] > 0.52) built[c] = cover[c] = 0; else if ((!some || tight) && town[c] && built[c] < 0.7) { built[c] = 1; cover[c] = Math.max(cover[c], 0.36); }
  // (where people build wall to wall a built-up patch is never thinly built, however quiet a hazy photograph makes it look)
  const wall = (PLOT[R.like || R.name] || PLOT.world).row; for (let c = 0; c < C; c++) if (cover[c]) cover[c] = Math.max(cover[c], wall * 0.6 * clamp((built[c] - 0.55) / 0.3, 0, 1));
  // Only where the map is bare: a gap in a town that has been drawn is a yard or a square, not a mistake. First the
  // whole square is weighed: where a third of what the photograph promises is there, somebody has drawn it, and only a
  // large and plainly built-up part they left out (a shanty town) is filled. Then each patch.
  hope = 0; for (let c = 0; c < C; c++) hope += cover[c]; const drawn = !only && has > hope * 0.37; if (drawn && (!tight || has > hope * 0.62)) return out;       // (elsewhere such parts are car parks and yards)
  const mapped = around(f.had, 4), hoped = around(cover, 4), near = around(f.had, 1), smooth = around(built, 1), open = new Uint8Array(C); let any = 0;
  for (let c = 0; c < C; c++) if (smooth[c] > (drawn ? 0.86 : 0.5) && built[c] > (drawn ? 0.8 : 0.42) && mapped[c] < hoped[c] * 0.35 && near[c] < 0.12 && (!drawn || cover[c] > 0.4)) { open[c] = 1; any++; }
  if (any < (drawn ? 60 : 6)) return out;
  // what is taken: streets, water, runways, what is mapped
  const taken = new Uint8Array(F * F), K = F / E;
  for (const p of feats.water || []) if (p.type === 3) paint(taken, F, p.rings, E); else if (p.type === 2) for (const r of p.rings) brush(taken, F, r, E, 8 / m);
  for (const p of feats.waterway || []) if (p.type === 2) for (const r of p.rings) brush(taken, F, r, E, (p.props.class === 'river' ? 16 : 7) / m);
  for (const p of feats.aeroway || []) if (p.type === 3) paint(taken, F, p.rings, E); else if (p.type === 2) for (const r of p.rings) brush(taken, F, r, E, (p.props.class === 'runway' ? 160 : 70) / m);
  for (const p of feats.landuse || []) if (p.type === 3 && /^(cemetery|pitch|track|playground|stadium|railway|military|quarry|zoo|theme_park|school|kindergarten|college|university|hospital)$/.test(p.props.class)) paint(taken, F, p.rings, E);
  for (const p of feats.landcover || []) if (p.type === 3 && /^(wood|forest|sand|ice|wetland)$/.test(p.props.class)) paint(taken, F, p.rings, E);
  for (const p of feats.building || []) if (p.type === 3) { paint(taken, F, p.rings, E); for (const r of p.rings) brush(taken, F, r.concat(r[0], r[1]), E, 3 / m); }
  const streets = [];
  for (const p of feats.transportation || []) if (p.type === 2 && p.props.brunnel !== 'tunnel') { const c = p.props.class, w = WIDTH[c]; if (!w) continue; for (const r of p.rings) { brush(taken, F, r, E, (w + 1.2) / m); if (STREET.test(c)) streets.push({ r, half: w / 2, c }); } }
  // green ground (a field, a garden, trees) is not built on
  const L = photo.W, green = (x, y) => { const q = (Math.min(Math.max(Math.floor((y / E) * L), 0), L - 1) * L + Math.min(Math.max(Math.floor((x / E) * L), 0), L - 1)) * step, d = photo.d; return d[q + 1] > d[q] + 4 && d[q + 1] > d[q + 2] + 8; };
  const steps = lone ? terraced(photo.d, L, step) : null;
  const P = PLOT[R.like || R.name] || PLOT.world, lot = (i, k) => ih(where.x * 8191 + i * 7 + 13, where.y * 8191 + k * 131 + 29), at = (ab, t) => lerp(ab[0], ab[1], t); let no = 0;
  // A house with its street side starting at (x, y) (tile units), running w metres along (dx, dy) and d metres back
  // along (ex, ey): put up if all of it is free. Every dot under it is looked at.
  const put = (x, y, dx, dy, ex, ey, w, d, i, any = false) => {
    const cx = x + (dx * w / 2 + ex * d / 2) / m, cy = y + (dy * w / 2 + ey * d / 2) / m; if (cx < 0 || cy < 0 || cx >= E || cy >= E) return false;
    const c = Math.floor((cy / E) * N) * N + Math.floor((cx / E) * N); if (!open[c] || (steps && !steps[Math.floor((cy / E) * G) * G + Math.floor((cx / E) * G)])) return false;
    const nw = Math.max(2, Math.ceil(w / (m * u) / 0.8)), nd = Math.max(2, Math.ceil(d / (m * u) / 0.8)); let g = 0; const hit = [];
    for (let a = 0; a <= nw; a++) for (let b = 0; b <= nd; b++) {
      const px = x + (dx * w * a / nw + ex * d * b / nd) / m, py = y + (dy * w * a / nw + ey * d * b / nd) / m; if (px < 1 || py < 1 || px > E - 1 || py > E - 1) return false;
      const q = Math.floor(py * K) * F + Math.floor(px * K); if (taken[q]) return false; hit.push(q); if (green(px, py)) g++;
    }
    if (g > hit.length * 0.55 && !any) return false;
    for (const q of hit) taken[q] = 1;
    const pt = (a, b) => [x + (dx * a + ex * b) / m, y + (dy * a + ey * b) / m]; let ring;
    // one in five has a wing: an L
    if (lot(i, 5) < 0.2 && w > 8 && d > 8) { const a = w * lerp(0.45, 0.65, lot(i, 6)), b = d * lerp(0.5, 0.7, lot(i, 7)); ring = [pt(0, 0), pt(w, 0), pt(w, b), pt(a, b), pt(a, d), pt(0, d)]; } else ring = [pt(0, 0), pt(w, 0), pt(w, d), pt(0, d)];
    let r = ring.flat(); if (area2(r) < 0) r = ring.reverse().flat();
    out.push({ type: 3, rings: [r], props: {}, made: 1 }); return true;
  };
  const near2 = around(f.road, 3), far = (c) => near2[c] === 0;
  // --- along the streets
  const turn = new Float32Array(C).fill(-9);                                         // the way the nearest street runs, for the rows behind
  streets.sort((a, b) => b.half - a.half || a.r[0] - b.r[0] || a.r[1] - b.r[1]);
  for (const s of streets) {
    const r = s.r, n = r.length / 2, acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(r[i * 2] - r[i * 2 - 2], r[i * 2 + 1] - r[i * 2 - 1]) * m);
    const len = acc[n - 1]; if (len < 6) continue;
    const on = (t) => { t = clamp(t, 0, len); let i = 1; while (i < n - 1 && acc[i] < t) i++; const k = (t - acc[i - 1]) / Math.max(acc[i] - acc[i - 1], 1e-6); return [lerp(r[i * 2 - 2], r[i * 2], k), lerp(r[i * 2 - 1], r[i * 2 + 1], k)]; };
    for (let t = 0; t < len; t += 12) { const a = on(t), b = on(t + 3), x = Math.floor((a[0] / E) * N), y = Math.floor((a[1] / E) * N); if (x >= 0 && y >= 0 && x < N && y < N && turn[y * N + x] < -8) turn[y * N + x] = Math.atan2(b[1] - a[1], b[0] - a[0]); }
    if (s.c === 'service' && len < 40) continue;
    for (const side of [1, -1]) {
      let t = 1 + 5 * lot(++no, 1);
      while (t < len - 4) {
        const i = ++no, a = on(t), c = clamp(Math.floor((a[1] / E) * N), 0, N - 1) * N + clamp(Math.floor((a[0] / E) * N), 0, N - 1), big = f.work[c] > 0.5, dense = cover[c];
        let w = at(P.w, lot(i, 2)), d = at(P.d, lot(i, 3)), gap = lot(i, 4) < P.row ? 0.05 : at(P.gap, lot(i, 8)), back = at(P.back, lot(i >> 3, 9));
        if (big) { w = lerp(18, 46, lot(i, 2) ** 1.5); d = lerp(14, 40, lot(i, 3) ** 1.3); gap = lerp(4, 14, lot(i, 8)); back = lerp(5, 12, lot(i >> 2, 9)); }
        else if (dense > 0.42 && tight) { w *= 0.62; d *= 0.62; } else if (dense > 0.42 && lot(i, 10) < 0.35) { w *= 1.6; d *= 1.25; }          // a block of flats among the houses
        // where the photograph shows it thinly built, the plots are wider
        gap += Math.max(0, w * (0.30 / Math.max(dense, 0.05) - 1) * 0.6) * lot(i, 11);
        const b = on(t + w), dx0 = b[0] - a[0], dy0 = b[1] - a[1], l = Math.hypot(dx0, dy0); if (t + w > len + 1 || l * m < w * 0.9) { t += 5; continue; }
        const dx = dx0 / l, dy = dy0 / l, ex = -dy * side, ey = dx * side, o = (s.half + back + 0.9) / m;
        const done = put(a[0] + ex * o, a[1] + ey * o, dx, dy, ex, ey, w, d, i) || put(a[0] + ex * o, a[1] + ey * o, dx, dy, ex, ey, w * 0.8, d * 0.7, i);
        t += done ? w + gap : 4;
      }
    }
  }
  // (a village without a street in the map: in China its rows run from west to east, elsewhere each has a way of its own)
  if (lone) for (let c = 0; c < C; c++) if (town[c] && (only || far(c))) turn[c] = (lot(town[c], 15) - 0.5) * (R.name === 'china' ? 0.12 : 0.9);
  // --- and behind them, in rows that lie as the nearest street does (a patch far from any lies as its neighbours do)
  for (let pass = 0; pass < 24; pass++) { let left = 0; const was = turn.slice(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = y * N + x; if (was[c] > -8) continue; left++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X2 = x + a, Y2 = y + b; if (X2 < 0 || Y2 < 0 || X2 >= N || Y2 >= N) continue; const v = was[Y2 * N + X2]; if (v > -8) { turn[c] = v; break; } } } if (!left) break; }
  for (let c = 0; c < C; c++) {
    if (!open[c]) continue;
    const big = f.work[c] > 0.5, th = Math.round((turn[c] > -8 ? turn[c] : 0) / 0.12) * 0.12, dx = Math.cos(th), dy = Math.sin(th), ex = -dy, ey = dx, sm = !big && tight && cover[c] > 0.42 ? 0.62 : 1, w0 = big ? 34 : ((P.w[0] + P.w[1]) / 2) * sm, d0 = big ? 26 : ((P.d[0] + P.d[1]) / 2) * sm;
    const room = Math.max(1, 0.34 / Math.max(cover[c], 0.06)), su = w0 + (big ? 9 : lerp(P.gap[0], P.gap[1], 0.4) * (1 - P.row)) + (room - 1) * w0 * 0.35, sv = d0 + (big ? 12 : lerp(P.yard[0], P.yard[1], 0.5) * (sm < 1 ? 0.35 : 1)) + (room - 1) * d0 * 0.35;
    // the corners of a grid laid over the whole square this way round that fall in this patch
    const x0 = (c % N) * E / N, y0 = Math.floor(c / N) * E / N, k = E / N, U = [], V = []; for (const [a, b] of [[0, 0], [k, 0], [0, k], [k, k]]) { U.push(((x0 + a) * dx + (y0 + b) * dy) * m); V.push(((x0 + a) * ex + (y0 + b) * ey) * m); }
    for (let iv = Math.ceil(Math.min(...V) / sv); iv * sv <= Math.max(...V); iv++) for (let iu = Math.ceil(Math.min(...U) / su); iu * su <= Math.max(...U); iu++) {
      const U0 = iu * su, V0 = iv * sv, x = (U0 * dx + V0 * ex) / m, y = (U0 * dy + V0 * ey) / m; if (x < x0 || x >= x0 + k || y < y0 || y >= y0 + k) continue;
      const i = 100000 + iu * 977 + iv * 7919, small = !big && tight && cover[c] > 0.42 ? 0.62 : 1, w = big ? lerp(16, 34, lot(i, 2)) : at(P.w, lot(i, 2)) * small, d = big ? lerp(12, 26, lot(i, 3)) : at(P.d, lot(i, 3)) * small, jx = (lot(i, 12) - 0.5) * 1.6, jy = (lot(i, 13) - 0.5) * 2.4, X1 = x + (dx * jx + ex * jy) / m, Y1 = y + (dy * jx + ey * jy) / m;
      if (lot(i, 14) > 0.25 + 1.6 * cover[c] / 0.34) continue;
      put(X1, Y1, dx, dy, ex, ey, w, d, i) || put(X1, Y1, dx, dy, ex, ey, w * 0.75, d * 0.7, i);
    }
  }
  // --- where people build wall to wall, small ones in the gaps that are left: an old town is one mass of roofs with lanes in it
  if (P.row >= 0.7) for (let c = 0; c < C; c++) {
    if (!open[c] || cover[c] < 0.36 || f.work[c] > 0.5) continue;
    const th = Math.round((turn[c] > -8 ? turn[c] : 0) / 0.12) * 0.12, dx = Math.cos(th), dy = Math.sin(th), x0 = (c % N) * E / N, y0 = Math.floor(c / N) * E / N, k = Math.floor(E / N * m / 2.8), packed = cover[c] > 0.42 && built[c] > 0.8;          // (a lane in deep shade looks green in a hazy photograph)
    for (let q = 0; q < k * k; q++) { const i = 900000 + c * 211 + q, z = lerp(6, 11.5, lot(i, 2)), x = x0 + ((q % k) * 2.8) / m, y = y0 + (Math.floor(q / k) * 2.8) / m; put(x, y, dx, dy, -dy, dx, z, lerp(6, 11, lot(i, 3)), i, packed) || put(x, y, dx, dy, -dy, dx, 5.4, 5.4, i, packed); }
  }
  return out;
}
