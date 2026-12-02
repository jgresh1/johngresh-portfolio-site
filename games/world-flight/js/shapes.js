// shapes.js — every building of one map tile, as walls and roofs ready for the graphics card. Runs in the map
// worker (maps.worker.js), never on the page.
//
// The map gives an outline for each building and, for some, a height and a wall colour. It does not say what a
// building is. That is worked out here from what else the tile holds:
//
//   a marker inside the outline   church, mosque, school, hospital, hotel, car park, stadium, town hall, shop ...
//   the land it stands on          industrial, retail, commercial, residential, school grounds, airfield, stadium
//   its outline                    size, how long and thin, how round, whether it shares walls with its neighbours
//   its neighbourhood              how much of the ground round it is built on, and how tall what has been measured is
//
// Each kind then gets its own height where nobody measured one, its own roof (flat with a parapet and plant,
// pitched, hipped, barrel, sawtooth, a bowl, a dome ...), its own walls and windows (blocks.js draws those from the
// few numbers given to every corner here), and what belongs on it: a steeple, a minaret, a chimney, a crown.
//
// Two rules keep neighbouring tiles agreeing. A small building that lies across an edge is in both tiles whole:
// the tile its middle is in draws it. A large one is cut at the edge, each tile draws its part, and what it looks
// like is decided from the cut alone, so both parts come out the same.

/* ------------------------------------------------------------------ triangles for a footprint (ear clipping, after Mapbox's earcut) */
export function earcut(data, holes) {
  const out = [], outerLen = holes.length ? holes[0] * 2 : data.length;        // (holes are given as point numbers)
  let outer = linked(data, 0, outerLen, true);
  if (!outer || outer.next === outer.prev) return out;
  if (holes.length) outer = eliminateHoles(data, holes, outer);
  clip(outer, out, 0);
  return out;
}
function node(i, x, y, last) {
  const p = { i, x, y, prev: null, next: null };
  if (!last) { p.prev = p; p.next = p; } else { p.next = last.next; p.prev = last; last.next.prev = p; last.next = p; }
  return p;
}
function linked(data, start, end, clockwise) {
  let last = null, a = 0;
  for (let i = start, j = end - 2; i < end; j = i, i += 2) a += (data[j] - data[i]) * (data[i + 1] + data[j + 1]);
  if (clockwise === a > 0) for (let i = start; i < end; i += 2) last = node(i / 2, data[i], data[i + 1], last);
  else for (let i = end - 2; i >= start; i -= 2) last = node(i / 2, data[i], data[i + 1], last);
  if (last && last.x === last.next.x && last.y === last.next.y) { const n = last.next; remove(last); last = n; }
  return last;
}
const remove = (p) => { p.next.prev = p.prev; p.prev.next = p.next; };
const area = (p, q, r) => (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
const inTri = (ax, ay, bx, by, cx, cy, px, py) => (cx - px) * (ay - py) >= (ax - px) * (cy - py) && (ax - px) * (by - py) >= (bx - px) * (ay - py) && (bx - px) * (cy - py) >= (cx - px) * (by - py);
function filter(start, end) {
  if (!start) return start;
  end ??= start;
  let p = start, again;
  do {
    again = false;
    if ((p.x === p.next.x && p.y === p.next.y) || area(p.prev, p, p.next) === 0) { remove(p); p = end = p.prev; if (p === p.next) break; again = true; } else p = p.next;
  } while (again || p !== end);
  return end;
}
function isEar(ear) {
  const a = ear.prev, b = ear, c = ear.next;
  if (area(a, b, c) >= 0) return false;
  let p = c.next;
  while (p !== a) { if (inTri(a.x, a.y, b.x, b.y, c.x, c.y, p.x, p.y) && area(p.prev, p, p.next) >= 0) return false; p = p.next; }
  return true;
}
function clip(ear, out, pass) {
  if (!ear) return;
  let stop = ear, guard = 0;
  while (ear.prev !== ear.next) {
    const prev = ear.prev, next = ear.next;
    if (isEar(ear)) { out.push(prev.i, ear.i, next.i); remove(ear); ear = next.next; stop = next.next; continue; }
    ear = next;
    if (ear === stop) {
      if (!pass) { ear = filter(ear); stop = ear; pass = 1; if (!ear) return; continue; }
      // no clean ear left (a footprint that crosses itself): take the corners as they come, so it always ends
      if (++guard > 4096) return;
      out.push(ear.prev.i, ear.i, ear.next.i); const n = ear.next; remove(ear); ear = n; stop = n;
    }
  }
}
function eliminateHoles(data, holes, outer) {
  const queue = [];
  for (let i = 0; i < holes.length; i++) {
    const s = holes[i] * 2, e = i < holes.length - 1 ? holes[i + 1] * 2 : data.length, list = linked(data, s, e, false);
    if (!list) continue;
    let left = list, p = list; do { if (p.x < left.x || (p.x === left.x && p.y < left.y)) left = p; p = p.next; } while (p !== list);
    queue.push(left);
  }
  queue.sort((a, b) => a.x - b.x);
  for (const h of queue) {
    const bridge = findBridge(h, outer);
    if (!bridge) continue;
    const b2 = split(bridge, h);
    filter(b2, b2.next); outer = filter(bridge, bridge.next);
  }
  return outer;
}
function findBridge(hole, outer) {
  let p = outer, qx = -Infinity, m = null;
  const hx = hole.x, hy = hole.y;
  do {
    if (hy <= p.y && hy >= p.next.y && p.next.y !== p.y) {
      const x = p.x + (hy - p.y) * (p.next.x - p.x) / (p.next.y - p.y);
      if (x <= hx && x > qx) { qx = x; m = p.x < p.next.x ? p : p.next; if (x === hx) return m; }
    }
    p = p.next;
  } while (p !== outer);
  if (!m) return null;
  const stop = m, mx = m.x, my = m.y; let tanMin = Infinity;
  p = m;
  do {
    if (hx >= p.x && p.x >= mx && hx !== p.x && inTri(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, p.x, p.y)) {
      const tan = Math.abs(hy - p.y) / (hx - p.x);
      if (locallyInside(p, hole) && (tan < tanMin || (tan === tanMin && p.x > m.x))) { m = p; tanMin = tan; }
    }
    p = p.next;
  } while (p !== stop);
  return m;
}
const locallyInside = (a, b) => (area(a.prev, a, a.next) < 0 ? area(a, b, a.next) >= 0 && area(a, a.prev, b) >= 0 : area(a, b, a.prev) < 0 || area(a, a.next, b) < 0);
function split(a, b) {
  const a2 = { i: a.i, x: a.x, y: a.y, prev: null, next: null }, b2 = { i: b.i, x: b.x, y: b.y, prev: null, next: null }, an = a.next, bp = b.prev;
  a.next = b; b.prev = a; a2.next = an; an.prev = a2; b2.next = a2; a2.prev = b2; bp.next = b2; b2.prev = bp;
  return b2;
}

/* ------------------------------------------------------------------ small tools */
const fract = (v) => v - Math.floor(v);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
// a number from 0 to 1 that depends only on two whole numbers (the same on every computer and in every tile)
const ih = (a, b) => { let h = (Math.imul(a | 0, 0x9E3779B1) ^ Math.imul(b | 0, 0x85EBCA6B)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297A2D39) >>> 0; h ^= h >>> 15; return (h >>> 0) / 4294967296; };
// the k-th draw for a building whose own number is `seed`
const rnd = (seed, k) => ih(Math.floor(seed * 16777216), k * 7919 + 13);
// twice the signed area of a ring; outer rings come out positive (the tile's y runs downwards)
export function area2(r) { let a = 0; for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a; }
function inside(r, x, y) {
  let c = false;
  for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) { const yi = r[i + 1], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) c = !c; }
  return c;
}
// what is left of a ring on one side of a line: the points with s * ( x*nx + y*ny - c ) >= 0
function clipHalf(r, nx, ny, c, s) {
  const out = [], n = r.length; if (n < 6) return out;
  let px = r[n - 2], py = r[n - 1], pd = s * (px * nx + py * ny - c);
  for (let i = 0; i < n; i += 2) {
    const x = r[i], y = r[i + 1], d = s * (x * nx + y * ny - c);
    if ((d >= 0) !== (pd >= 0)) { const t = pd / (pd - d); let qx = px + (x - px) * t, qy = py + (y - py) * t; if (ny === 0) qx = c / nx; else if (nx === 0) qy = c / ny; out.push(qx, qy); }
    if (d >= 0) out.push(x, y);
    px = x; py = y; pd = d;
  }
  return out;
}
const clipBox = (r, E) => clipHalf(clipHalf(clipHalf(clipHalf(r, 1, 0, 0, 1), 1, 0, E, -1), 0, 1, 0, 1), 0, 1, E, -1);

// The way a footprint lies: the direction most of its walls run in (walls at right angles count as the same
// direction), and how far it reaches along and across that. `keep`: take the direction as given.
function axes(P, th, keep = false) {
  const ax = Math.cos(th), az = Math.sin(th); let s0 = 1e9, s1 = -1e9, d0 = 1e9, d1 = -1e9;
  for (let i = 0; i < P.length; i += 2) { const s = P[i] * ax + P[i + 1] * az, d = -P[i] * az + P[i + 1] * ax; if (s < s0) s0 = s; if (s > s1) s1 = s; if (d < d0) d0 = d; if (d > d1) d1 = d; }
  if (!keep && d1 - d0 > s1 - s0) return axes(P, th + Math.PI / 2, true);
  return { ax, az, bx: -az, bz: ax, s0, s1, d0, d1, L: Math.max(s1 - s0, 0.01), W: Math.max(d1 - d0, 0.01), mid: (d0 + d1) / 2, sm: (s0 + s1) / 2 };
}
function frameOf(P) {
  let c = 0, s = 0;
  for (let i = 0, n = P.length, j = n - 2; i < n; j = i, i += 2) { const dx = P[i] - P[j], dz = P[i + 1] - P[j + 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; const a = Math.atan2(dz, dx) * 4; c += l * Math.cos(a); s += l * Math.sin(a); }
  return axes(P, Math.atan2(s, c) / 4);
}
// A ring moved inwards by d metres all round. Nothing (null) where the shape is too thin or too crooked for that.
function inset(P, d) {
  const n = P.length / 2, out = new Array(P.length), A = area2(P); if (n < 3 || A <= 0) return null;
  for (let i = 0; i < n; i++) {
    const h = (i + n - 1) % n, j = (i + 1) % n;
    let e1x = P[i * 2] - P[h * 2], e1z = P[i * 2 + 1] - P[h * 2 + 1], e2x = P[j * 2] - P[i * 2], e2z = P[j * 2 + 1] - P[i * 2 + 1];
    const l1 = Math.hypot(e1x, e1z) || 1, l2 = Math.hypot(e2x, e2z) || 1; e1x /= l1; e1z /= l1; e2x /= l2; e2z /= l2;
    const n1x = -e1z, n1z = e1x;                     // (the inside is to this side of a wall)
    let bx = n1x - e2z, bz = n1z + e2x; const bl = Math.hypot(bx, bz);
    if (bl < 1e-3) { bx = n1x; bz = n1z; } else { bx /= bl; bz /= bl; }
    const m = d / Math.max(bx * n1x + bz * n1z, 0.34);
    out[i * 2] = P[i * 2] + bx * m; out[i * 2 + 1] = P[i * 2 + 1] + bz * m;
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((out[j * 2] - out[i * 2]) * (P[j * 2] - P[i * 2]) + (out[j * 2 + 1] - out[i * 2 + 1]) * (P[j * 2 + 1] - P[i * 2 + 1]) <= 0) return null; }
  return area2(out) > A * 0.04 ? out : null;
}
const circle = (cx, cz, r, n) => { const P = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; P.push(cx + Math.cos(t) * r, cz + Math.sin(t) * r); } return P; };
const boxRing = (F, s, d, hs, hd) => { const P = []; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push((s + u * hs) * F.ax + (d + v * hd) * F.bx, (s + u * hs) * F.az + (d + v * hd) * F.bz); return P; };

/* ------------------------------------------------------------------ colours (written as on a screen, kept as light) */
const C = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); };
const P_ = (...hex) => hex.map(C);
const pick = (list, r) => list[Math.min(Math.floor(r * list.length), list.length - 1)];
const BRICK = P_('#946a58', '#85594a', '#a07a64', '#765246', '#ad8c76', '#8f7262', '#b9a084', '#8a6454');
const RENDER = P_('#e2ddd0', '#d5cdbb', '#c9c2b2', '#e6e0cf', '#d8c9a8', '#cbb9a0', '#dcd6cc', '#bfb8ab', '#d9c7b4', '#c7ccc8');
const SIDING = P_('#e8e4da', '#d9d2c2', '#cfc6b4', '#b9b3a8', '#c9ccc9', '#a8a9a4', '#d8cfae', '#b7c2c4', '#a9b39c', '#8d8272', '#e3dccf', '#c3b9a6', '#9aa5ad', '#7f8a86');
const CONCRETE = P_('#b5b2aa', '#a5a39d', '#c2bfb6', '#9a9892', '#cfcbc0', '#aeaaa0');
const STONE = P_('#cdc5b0', '#bdb49e', '#d6cfbd', '#b0a890', '#c4b49a', '#d2c4b2', '#a99f8c');
const GLASS = P_('#3d5568', '#2f4a4a', '#4a5a66', '#26323c', '#5a4a3a', '#3a4c40', '#56707f', '#1e2428', '#46627a', '#34404a');
const METAL = P_('#c9cbc8', '#b9bcb8', '#d6d2c4', '#a9b4ba', '#9fae9c', '#8f9498', '#b5a999', '#7f8a8f', '#d8d9d6');
const BARNC = P_('#8e3b30', '#7a3a30', '#6b4a3a', '#8a8d8c', '#5f7460', '#d9d6cc', '#9c7a58');
const TANKC = P_('#e4e4e0', '#d2d4d2', '#c3c6c6', '#b8b2a4', '#9a7a62', '#dcd8c8');
const PALE = P_('#ece9e2', '#e0ddd4', '#d6d8d6', '#e4dccb', '#cfd3d2', '#d8cdbd');
const SIGN = P_('#b03a30', '#2f5fa8', '#d9892b', '#2f8a55', '#d7c23a', '#6a3f8a', '#1f8a8a', '#c4c6c4', '#30343a');
const SHINGLE = P_('#4b4a48', '#5a5550', '#3e3f42', '#6a5f55', '#565c60', '#70655a', '#7a6a5c');
const TILE = P_('#a8603f', '#b56f4a', '#96553a', '#c07f58', '#a56a4c');
const TILE_DARK = P_('#7d4a38', '#8a5540', '#6d4a40');
const SLATE = P_('#4e5358', '#5d6266', '#43474c', '#575a5c');
const TILE_GREY = P_('#5a6068', '#4a5058', '#6a6e72', '#3f4a5a', '#4a5a50');
const METALR = P_('#b9bdbd', '#cfd2d0', '#9fa5a6', '#8f9aa0', '#9c5046', '#6f8a74', '#7a8ea0', '#d9dbd8');
const FLATR = P_('#8d8d88', '#a3a29c', '#6f706d', '#b9b7ae', '#d2d0c9', '#5d5e5c', '#9a968c');
const DOME = P_('#d9d2c0', '#3f7f6a', '#c9b060', '#8fb0c0', '#e6e2d8', '#6f9a86');
const SEATS = P_('#8a8e92', '#345f9a', '#9a3a34', '#2f7a50', '#b9b9b4', '#c98a2b');
// the colours the map itself gives for the commonest wall materials, and what each is: [walls drawn as, ...]
const MAT = { STUCCO: 0, BRICK: 1, STONE: 2, GLASS: 3, METAL: 4, SIDING: 5 };
const MAPPED = { '#bd8161': 1, '#6a7880': 2, '#d3c2b0': 2, '#b4a995': 2, '#5a81a0': 3, '#b7b1a6': 4, '#d48741': 5, '#dadbdb': 0, '#9d8b75': 0, '#b3b0a9': 0 };
const NAMED = { white: '#f2f2f0', black: '#2a2a2c', grey: '#8e8e8e', gray: '#8e8e8e', red: '#a03a30', brown: '#7a5a44', yellow: '#d8c070', beige: '#d5c8ae', blue: '#4f6f9a', green: '#5a7a58', orange: '#c9803a', silver: '#c0c4c8', pink: '#d8a8a0', tan: '#c8ae8c', maroon: '#6e2a2a', cream: '#ece4cf' };
function mapColour(s) {
  if (!s) return null; s = String(s).toLowerCase().trim(); s = NAMED[s] || s;
  if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  if (!/^#[0-9a-f]{6}$/.test(s)) return null;
  // nothing in the open air is quite black or quite white
  return { c: C(s).map((v) => clamp(v, 0.02, 0.78)), m: MAPPED[s] };
}

/* ------------------------------------------------------------------ how people build, by part of the world */
// flat: how many houses have flat roofs. two: how many have an upstairs. pitch: the slope of a house roof (degrees).
// roofs: what pitched roofs are covered with (used where the photograph cannot say). urban: storeys of a building in
// the built-up middle of a town that nobody has measured. brick: how many houses are brick. side: boarded walls.
function region(lat, lon) {
  const box = (a, b, c, d) => lat >= a && lat <= b && lon >= c && lon <= d;
  if (lat < 25.5 ? box(-56, 25.5, -120, -32) : box(25.5, 31, -115, -100)) return { flat: 0.5, two: 0.4, pitch: [16, 26], roofs: TILE.concat(METALR), urban: [2, 6], brick: 0.1, side: false, mans: 0.05 };       // Latin America
  if (box(24, 72, -170, -50)) return { flat: 0.03, two: 0.36, pitch: [22, 36], roofs: SHINGLE, urban: [2, 5], brick: 0.28, side: true, mans: 0.04 };                           // North America
  if (box(49.9, 61, -11, 2)) return { flat: 0.03, two: 0.9, pitch: [32, 44], roofs: SLATE.concat(TILE_DARK), urban: [3, 5], brick: 0.6, side: false, mans: 0.25 };            // Britain, Ireland
  if (box(50.4, 55.5, 2, 15)) return { flat: 0.06, two: 0.9, pitch: [36, 50], roofs: TILE_DARK.concat(TILE, SLATE), urban: [3, 5], brick: 0.55, side: false, mans: 0.3 };      // Low Countries, north Germany
  if (box(55.5, 72, 4, 32)) return { flat: 0.04, two: 0.6, pitch: [26, 40], roofs: SLATE.concat(TILE_DARK, METALR), urban: [3, 6], brick: 0.15, side: true, mans: 0.2 };       // Scandinavia, the Baltic
  if (box(43.3, 55.5, -5, 25)) return { flat: 0.05, two: 0.85, pitch: [32, 46], roofs: SLATE.concat(TILE, TILE_DARK), urban: [4, 6], brick: 0.05, side: false, mans: 0.65 };   // France, central Europe
  if (box(43.3, 72, 25, 180)) return { flat: 0.08, two: 0.4, pitch: [24, 38], roofs: METALR.concat(TILE_DARK, SLATE), urban: [4, 9], brick: 0.15, side: false, mans: 0.1 };     // eastern Europe, Russia
  if (box(35, 43.3, -11, 45)) return { flat: 0.12, two: 0.75, pitch: [20, 32], roofs: TILE, urban: [4, 6], brick: 0.04, side: false, mans: 0.3 };                               // southern Europe
  if (box(10, 40, -18, 78)) return { flat: 0.85, two: 0.6, pitch: [14, 24], roofs: TILE, urban: [3, 6], brick: 0.04, side: false, mans: 0.02 };                                 // North Africa to Pakistan
  if (box(18, 54, 100, 150)) return { flat: 0.3, two: 0.8, pitch: [22, 34], roofs: TILE_GREY.concat(SLATE), urban: [3, 8], brick: 0.04, side: false, mans: 0.05 };              // East Asia
  if (box(-11, 36, 68, 155)) return { flat: 0.45, two: 0.55, pitch: [18, 30], roofs: TILE.concat(METALR), urban: [3, 6], brick: 0.06, side: false, mans: 0.03 };               // South and South-East Asia
  if (box(-36, 16, -20, 53)) return { flat: 0.2, two: 0.15, pitch: [12, 22], roofs: METALR, urban: [2, 4], brick: 0.1, side: false, mans: 0.02 };                               // Africa south of the Sahara
  if (box(-50, -9, 110, 180)) return { flat: 0.04, two: 0.25, pitch: [18, 28], roofs: TILE.concat(METALR), urban: [2, 5], brick: 0.5, side: true, mans: 0.04 };                // Australia, New Zealand
  return { flat: 0.1, two: 0.5, pitch: [22, 36], roofs: SHINGLE.concat(TILE), urban: [3, 5], brick: 0.2, side: false, mans: 0.1 };
}

/* ------------------------------------------------------------------ what the tile says about the ground and what is in the buildings */
// the land a building stands on (the surest first)
const LAND = { stadium: 1, hospital: 2, school: 3, college: 3, university: 3, kindergarten: 3, military: 5, railway: 6, bus_station: 6, garages: 8, industrial: 9, retail: 10, commercial: 11, residential: 12 };
const SHOPS = new Set(['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'shop', 'grocery', 'bakery', 'clothing_store', 'hairdresser', 'alcohol_shop', 'ice_cream', 'butcher', 'pharmacy', 'laundry', 'car', 'bicycle', 'music', 'post', 'dentist', 'doctors', 'veterinary', 'pub', 'beauty', 'convenience', 'books', 'furniture', 'hardware', 'jewelry', 'shoes', 'optician', 'florist', 'gift', 'toys', 'electronics', 'mobile_phone', 'supermarket', 'nightclub', 'biergarten', 'food_court']);
// a marker's class and subclass -> what a building holding it is (1 church, 2 mosque, 3 other place of worship,
// 4 hospital, 5 school, 6 stadium, 7 hotel, 8 car park, 9 public building, 10 castle, 11 station, 12 large shop,
// 13 filling station, 14 cinema or theatre, 15 sports hall; 20 it has shops in it, 21 offices, 22 rooms to live in)
function markerKind(c, s) {
  if (c === 'place_of_worship') return s === 'muslim' ? 2 : !s || s === 'christian' || s === 'place_of_worship' ? 1 : 3;
  if (c === 'hospital') return s === 'hospital' ? 4 : 20;
  if (c === 'school' || c === 'college') return s === 'dormitory' ? 22 : 5;
  if (c === 'stadium') return 6;
  if (c === 'lodging') return s === 'hotel' || s === 'motel' || s === 'hostel' || s === 'resort' ? 7 : 0;
  if (c === 'parking') return 8;
  if (c === 'town_hall' || c === 'museum' || c === 'library' || c === 'police' || c === 'fire_station' || c === 'courthouse') return 9;
  if (c === 'castle') return 10;
  if (c === 'railway') return s === 'station' || s === 'halt' ? 11 : 0;
  if (s === 'supermarket' || s === 'mall' || s === 'department_store' || s === 'wholesale' || s === 'doityourself') return 12;
  if (c === 'fuel') return 13;
  if (c === 'cinema' || c === 'theatre') return 14;
  if (c === 'sports_centre') return 15;
  if (c === 'post') return s === 'post_office' ? 20 : 0;
  if (c === 'office' || c === 'bank') return 21;
  return SHOPS.has(c) || SHOPS.has(s) ? 20 : 0;
}

export const KIND = { GEN: 0, HOUSE: 1, TERRACE: 2, SHED: 3, FLATS: 4, FLATS_TOWER: 5, OFFICE: 6, TOWER: 7, SHOP: 8, BIGBOX: 9, WAREHOUSE: 10, FACTORY: 11, TANK: 12, CARPARK: 13, CHURCH: 14, MOSQUE: 15, TEMPLE: 16, SCHOOL: 17, HOSPITAL: 18, HOTEL: 19, CIVIC: 20, STADIUM: 21, HANGAR: 22, TERMINAL: 23, BARN: 24, CASTLE: 25, CANOPY: 26, HALL: 27 };
const K = KIND;

function classify(it) {
  const hh = it.mapped ? Math.max(it.h, it.top || 0) - (it.top ? 0 : it.base) : 0, a = Math.max(it.a, it.wa || 0), F = it.F, lu = it.lu, r1 = rnd(it.seed, 1), has = (c) => (it.pm >> c) & 1;
  if (it.cut) {
    // cut by the tile's edge: only what both parts know
    if (it.base > 0.5 && !it.top) return hh >= 40 ? K.TOWER : K.OFFICE;
    if (hh >= 45) return lu === 12 || r1 < 0.1 ? K.FLATS_TOWER : K.TOWER;
    if (hh >= 13.5) return lu === 12 ? K.FLATS : lu === 9 ? K.FACTORY : K.OFFICE;
    return lu === 9 || lu === 6 ? K.WAREHOUSE : lu === 10 ? K.BIGBOX : lu === 3 ? K.SCHOOL : lu === 2 ? K.HOSPITAL : lu === 12 ? K.FLATS : K.GEN;
  }
  if (it.base > 0.5 && !it.top) return hh >= 40 ? K.TOWER : K.OFFICE;      // something that starts above the ground
  // the markers inside it. One inside a very large building says less about the whole of it: a hospital has a chapel,
  // an office block a car park under it.
  if (has(4) && a > 300) return K.HOSPITAL; if (has(6) && a > 2000) return K.STADIUM;
  if ((has(1) || has(2) || has(3)) && a > 30 && a < 7000 && !(has(5) && a > 2500) && !(lu === 2 && a > 1500)) { if (has(2) && a > 50) return K.MOSQUE; if (has(1) && a > 50) return K.CHURCH; if (has(3)) return K.TEMPLE; }
  if (has(5) && a > 120) return K.SCHOOL; if (has(7) && a > 150) return K.HOTEL;
  if (has(8) && a > 500 && !it.shop && !it.off && !has(12)) return K.CARPARK; if ((has(9) || has(14)) && a > 100) return K.CIVIC;
  if (has(10)) return K.CASTLE; if (has(11) && a > 150) return K.TERMINAL;
  if (has(12)) { if (hh >= 14) { it.shop = true; return hh >= 45 ? K.TOWER : K.OFFICE; } return a > 1200 ? K.BIGBOX : K.SHOP; }      // (a department store many floors high is not a shed with a stripe)
  if (has(13) && a < 900 && hh < 9) return K.CANOPY; if (has(15) && a > 400) return K.HALL;
  if (it.air && a > 200) return a > 5000 && (F.fill < 0.8 || it.n > 8) ? K.TERMINAL : K.HANGAR;
  const slim = hh > 30 && hh > 2.2 * Math.sqrt(a);
  if (it.n >= 8 && it.compact > 0.9 && !slim && a < 8000 && (lu === 9 || a >= 28) && lu !== 1) return K.TANK;
  if (lu === 1 && a > 2500) return K.STADIUM; if (lu === 2 && a > 350) return K.HOSPITAL; if (lu === 3 && a > 150) return K.SCHOOL;
  if (hh >= 45) return lu !== 11 && !it.off && (lu === 12 || it.live || (!it.whole && F.W < 24 && F.L / F.W > 1.8 && r1 < 0.6) || r1 < 0.1) ? K.FLATS_TOWER : K.TOWER;
  if (hh >= 13.5) {
    if (lu === 9) return K.FACTORY; if (lu === 12 || it.live) return K.FLATS; if (lu === 10 || lu === 11 || it.off) return K.OFFICE;
    return ((F.W < 19 || it.party > 0.15) && r1 < 0.75) || r1 < 0.3 ? K.FLATS : K.OFFICE;
  }
  if (a < 30 || lu === 8) return K.SHED;
  if (lu === 9) return a > 250 ? (a > 5000 && r1 < 0.3 ? K.FACTORY : K.WAREHOUSE) : a < 90 ? K.SHED : K.GEN;
  if (lu === 10) return a > 1800 ? K.BIGBOX : K.SHOP;
  if (lu === 6 && a > 300) return K.WAREHOUSE;
  if (lu === 5) return a > 600 ? K.HALL : K.GEN;
  const dense = it.dens > 0.42, urban = it.dens > 0.24;
  if (a < 420) {
    if (lu === 11 && a > 150) return it.shop || r1 < 0.6 ? K.SHOP : K.OFFICE;
    if (dense && a > 60 && lu !== 9) return K.FLATS;              // the middle of a town: as tall as its neighbours
    if (it.party > 0.12 && urban) return K.TERRACE;
    if (it.shop && urban && lu !== 12) return K.SHOP;
    if (it.rural && a > 230 && F.L / F.W > 1.6) return K.BARN;
    return a < 45 ? K.SHED : K.HOUSE;
  }
  if (a < 2500) {
    if (lu === 12) return K.FLATS; if (lu === 11) return K.OFFICE;
    if (dense) return K.FLATS; if (it.shop) return K.SHOP;
    if (it.rural && F.fill > 0.7) return K.BARN;
    if (F.L / F.W > 2.4 && F.W < 24) return r1 < 0.5 ? K.FLATS : K.SHOP;       // long and thin: flats, or a row of shops
    return a > 1200 && F.fill > 0.78 && !urban ? (r1 < 0.5 ? K.WAREHOUSE : K.BIGBOX) : K.GEN;
  }
  if (lu === 12) return K.FLATS; if (lu === 11) return K.OFFICE;
  if (F.fill > 0.72 && !dense) return it.shop || r1 < 0.45 ? K.BIGBOX : K.WAREHOUSE;
  return K.GEN;
}

/* ------------------------------------------------------------------ what each kind looks like */
// roofs that are one shape pulled along the building: [how far across (-1 to 1), how high (0 to 1)], ...
const GABLE = [[-1, 0], [0, 1], [1, 0]];
const BARREL = [[-1, 0], [-0.82, 0.55], [-0.5, 0.86], [0, 1], [0.5, 0.86], [0.82, 0.55], [1, 0]];
const GAMBREL = [[-1, 0], [-0.62, 0.62], [0, 1], [0.62, 0.62], [1, 0]];
const MONO = [[-1, 0], [1, 1]];
const spans = (k) => { const p = []; for (let i = 0; i <= 2 * k; i++) p.push([-1 + i / k, i & 1]); return p; };                  // k ridges side by side
const teeth = (k) => { const p = [[-1, 0]]; for (let i = 0; i < k; i++) { const a = -1 + (2 * i) / k, b = -1 + (2 * (i + 1)) / k; p.push([a + (b - a) * 0.14, 1], [b, 0]); } return p; };      // a sawtooth: a steep glazed face, a long slope
const WIN = { NONE: 0, PUNCHED: 1, RIBBON: 2, CURTAIN: 3, DECKS: 4, HOUSE: 5, TALL: 6, HIGH: 7, BALCONY: 8 };
const GND = { NONE: 0, SHOP: 1, LOBBY: 2, DOORS: 3, DOOR: 4, BAND: 5 };

// Everything about one building that is not its outline: how tall, what roof, what walls. Draws come from the
// building's own number, so it is the same every time it is built.
function dress(it, R) {
  const k = it.kind, s = it.seed, r = (i) => rnd(s, i), cut = it.cut, F = it.F;
  const a = cut ? 1800 : it.a, W = cut ? 30 : F.W, L = cut ? 60 : F.L, dens = cut ? 0.3 : it.dens, holes = it.Hs.length > 0;
  const hh = it.mapped ? Math.max(it.h - it.base, 2.2) : 0, H = (guess) => (it.mapped ? hh : guess), hAll = it.top ? Math.max(it.top, hh) : hh, tallest = !it.top || it.h >= it.top - 0.5;
  const core = cut ? 0.3 : clamp(dens * 1.8, 0, 1) * 0.55 + clamp(it.tallNear / 70, 0, 1) * 0.45;
  const range = (ab, i) => ab[0] + Math.floor(r(i) * (ab[1] - ab[0] + 1));
  const simple = !cut && !holes;
  // d: the walls' height; then what stands on them
  const d = { wall: 3, fl: 3.2, win: WIN.PUNCHED, gnd: GND.NONE, mat: MAT.STUCCO, col: null, roof: pick(FLATR, r(21)), photo: 1, form: 'flat', rise: 0, prof: null, F, par: 0, plant: 0, lit: 0.12, warm: 0.3, bay: lerp(2.2, 3.4, r(22)), cope: 0, crown: 0, crownD: 0, mast: 0, top: 0, one: false };
  const pitched = (prof, deg, lo, hi, G = F) => { d.form = 'strip'; d.prof = prof; d.F = G; d.rise = clamp(Math.tan((deg * Math.PI) / 180) * (G.W / 2), lo, hi); };
  const walls = (total, lowest = 2.3) => (it.mapped ? Math.max(lowest, hh - d.rise) : total);
  const flatTop = (par, plant) => { d.form = 'flat'; d.par = cut ? 0 : par; d.plant = cut ? 0 : plant; d.cope = 1; };
  switch (k) {
    case K.HOUSE: case K.TERRACE: {
      const st = it.mapped ? 0 : k === K.TERRACE ? (dens > 0.4 ? 3 : 2) : a < 75 ? 1 : r(2) < R.two ? 2 : 1;
      d.win = WIN.HOUSE; d.gnd = GND.DOOR; d.fl = 2.75; d.bay = lerp(2.8, 3.6, r(3)); d.lit = 0.34; d.warm = 0.9;
      if (r(4) < R.brick * (k === K.TERRACE ? 1.5 : 1)) { d.mat = MAT.BRICK; d.col = pick(BRICK, r(5)); } else if (R.side) { d.mat = MAT.SIDING; d.col = pick(SIDING, r(5)); } else { d.mat = MAT.STUCCO; d.col = pick(RENDER, r(5)); }
      d.roof = pick(R.roofs, r(6)); d.photo = 0.72;
      if (!simple || F.fill < 0.5 || r(7) < R.flat) { d.form = 'flat'; d.roof = pick(FLATR, r(6)); d.photo = 1; }
      else {
        // a terrace's ridge runs along the row, across the walls it shares
        const G = k === K.TERRACE && it.partyTh != null ? axes(it.P, it.partyTh + Math.PI / 2, true) : F;
        const deg = lerp(R.pitch[0], R.pitch[1], r(8));
        if (it.n === 4 && k === K.HOUSE && (L / W < 1.25 || r(9) < 0.3)) { d.form = 'hip'; d.rise = clamp(Math.tan((deg * Math.PI) / 180) * (W / 2), 0.8, 5); }
        else if (F.fill < 0.72 && r(9) < 0.6) { d.form = 'inset'; d.ins = Math.min(W * 0.3, 3.5); d.rise = clamp(d.ins * Math.tan((deg * Math.PI) / 180), 0.8, 3.2); }
        else pitched(GABLE, deg, 0.8, 5.5, G);
      }
      d.wall = walls(st * 2.75 + 0.35, 2.4); d.chim = r(12) < R.chim;
      break;
    }
    case K.SHED:
      d.win = WIN.NONE; d.lit = 0; d.mat = R.side ? MAT.SIDING : r(3) < 0.5 ? MAT.STUCCO : MAT.METAL; d.col = pick(d.mat === MAT.METAL ? METAL : SIDING, r(5));
      d.roof = pick(R.roofs, r(6)); d.photo = 0.8;
      if (simple && it.n === 4 && r(7) > R.flat) pitched(r(8) < 0.5 ? GABLE : MONO, 16, 0.3, 1.1);
      d.wall = walls(2.3 + r(2) * 0.8, 1.9);
      break;
    case K.FLATS: {
      const nf = dens > 0.42 ? range(R.urban, 2) : dens > 0.25 ? 3 + (r(2) < 0.5 ? 1 : 0) : 2 + Math.floor(r(2) * 2.2);
      d.fl = 3.0; d.win = r(3) < 0.62 ? WIN.BALCONY : WIN.PUNCHED; d.gnd = it.shop || (dens > 0.45 && r(4) < 0.5) ? GND.SHOP : GND.NONE; d.bay = lerp(3.0, 4.0, r(5));
      d.mat = r(6) < R.brick + 0.05 ? MAT.BRICK : r(6) < 0.85 ? MAT.STUCCO : MAT.STONE; d.col = pick(d.mat === MAT.BRICK ? BRICK : d.mat === MAT.STUCCO ? RENDER : CONCRETE, r(7));
      d.lit = 0.33; d.warm = 0.82;
      if (simple && dens > 0.3 && r(8) < R.mans && F.W > 7) { d.form = 'inset'; d.ins = lerp(1.5, 2.4, r(9)); d.rise = lerp(2.2, 3.4, r(10)); d.roof = pick(R.roofs, r(11)); d.photo = 0.7; d.cope = 1; }
      else flatTop(0.5, a > 500 ? 1 : 0);
      d.wall = walls(nf * 3.0 + 0.8, 5);
      break;
    }
    case K.FLATS_TOWER:
      d.fl = 3.05; d.win = r(3) < 0.6 ? WIN.BALCONY : WIN.RIBBON; d.gnd = GND.LOBBY; d.mat = r(4) < 0.55 ? MAT.STONE : MAT.STUCCO; d.col = pick(d.mat === MAT.STONE ? CONCRETE : PALE, r(5));
      d.bay = lerp(3.4, 4.4, r(6)); d.lit = 0.36; d.warm = 0.75; flatTop(0.8, 2); if (!cut && tallest && r(7) < 0.5) { d.crown = 2.6 + r(8) * 2; d.crownD = clamp(W * 0.2, 2.5, 8); }
      d.wall = H(60);
      break;
    case K.OFFICE: {
      const nf = 1 + Math.round(core * 6 * (0.5 + r(2)));
      const q = r(3) + clamp((hAll - 20) / 80, 0, 0.25);
      d.fl = 3.8; d.lit = r(4) > 0.85 ? 0.5 : lerp(0.06, 0.26, r(5)); d.warm = 0.25;
      if (q < 0.4) { d.win = WIN.PUNCHED; d.mat = r(6) < R.brick * 0.8 + 0.05 ? MAT.BRICK : MAT.STONE; d.col = pick(d.mat === MAT.BRICK ? BRICK : r(7) < 0.5 ? STONE : CONCRETE, r(8)); }
      else if (q < 0.76) { d.win = WIN.RIBBON; d.mat = MAT.STONE; d.col = pick(r(7) < 0.5 ? CONCRETE : PALE, r(8)); }
      else { d.win = WIN.CURTAIN; d.mat = MAT.GLASS; d.col = pick(GLASS, r(8)); d.bay = 1.5; }
      d.gnd = it.shop ? GND.SHOP : it.mapped ? (hh > 9 ? GND.LOBBY : GND.NONE) : nf > 2 ? GND.LOBBY : GND.NONE;
      flatTop(0.7, 1 + (a > 900 ? 1 : 0) + (a > 2500 ? 1 : 0));
      d.wall = H(nf * 3.8 + 0.9);
      break;
    }
    case K.TOWER: {
      const q = r(3); d.fl = 3.9; d.gnd = GND.LOBBY; d.lit = r(4) > 0.8 ? 0.5 : lerp(0.08, 0.3, r(5)); d.warm = 0.2;
      if (q < 0.62) { d.win = WIN.CURTAIN; d.mat = MAT.GLASS; d.col = pick(GLASS, r(6)); d.bay = 1.5; }
      else if (q < 0.82) { d.win = WIN.RIBBON; d.mat = MAT.STONE; d.col = pick(r(7) < 0.5 ? CONCRETE : PALE, r(6)); d.bay = 2.8; }
      else { d.win = WIN.PUNCHED; d.mat = MAT.STONE; d.col = pick(STONE, r(6)); d.bay = lerp(1.8, 2.6, r(7)); }
      flatTop(0.9, 1);
      if (!cut && tallest) { d.crown = 3 + r(8) * 0.05 * hh; d.crownD = clamp(W * 0.17, 2.5, 10); if (hh > 110 && r(9) < 0.3) d.mast = hh * lerp(0.1, 0.22, r(10)); }
      d.wall = H(60);
      break;
    }
    case K.SHOP: {
      const nf = dens > 0.42 ? Math.max(2, range(R.urban, 2) - 1) : dens > 0.25 ? 2 : 1;
      d.fl = 3.2; d.win = WIN.PUNCHED; d.gnd = GND.SHOP; d.bay = lerp(3.0, 3.8, r(3)); d.lit = 0.12; d.warm = 0.7;
      d.mat = r(4) < R.brick + 0.08 ? MAT.BRICK : MAT.STUCCO; d.col = pick(d.mat === MAT.BRICK ? BRICK : RENDER, r(5));
      flatTop(0.6, a > 350 ? 1 : 0);
      d.wall = H(nf === 1 ? 4.4 + r(6) * 1.2 : 4.9 + (nf - 1) * 3.2);
      break;
    }
    case K.BIGBOX:
      d.win = WIN.NONE; d.gnd = GND.BAND; d.mat = MAT.STONE; d.col = pick(PALE.concat(CONCRETE), r(3)); d.bay = 6; d.lit = 0; d.one = true;
      flatTop(0.9, Math.min(2 + Math.floor(a / 2500), 6));
      d.wall = H(6.5 + Math.min(4, Math.sqrt(a) * 0.035) + r(4));
      break;
    case K.WAREHOUSE: case K.FACTORY: case K.HALL: {
      const fac = k === K.FACTORY, hall = k === K.HALL;
      d.win = fac || hall || r(3) < 0.4 ? WIN.HIGH : WIN.NONE; d.gnd = hall ? GND.NONE : GND.DOORS; d.bay = 6; d.lit = 0.03; d.one = true;
      d.mat = fac && r(4) < R.brick + 0.15 ? MAT.BRICK : hall && r(4) < 0.4 ? MAT.STONE : MAT.METAL; d.col = pick(d.mat === MAT.BRICK ? BRICK : d.mat === MAT.STONE ? PALE : METAL, r(5));
      d.roof = pick(METALR, r(6)); d.photo = 0.8;
      if (simple && F.fill > 0.74 && W < 420 && W > 6) {
        if (fac && r(7) < 0.55) { const n = clamp(Math.round(W / 9), 2, 14); d.form = 'strip'; d.prof = teeth(n); d.rise = lerp(2.0, 3.0, r(8)); }
        else if (hall && r(7) < 0.5) pitched(BARREL, 0, 0, 0), d.rise = clamp(W * 0.12, 1.5, 7);
        else { const n = Math.max(1, Math.round(W / 34)); d.form = 'strip'; d.prof = n === 1 ? GABLE : spans(n); d.rise = clamp(Math.tan((lerp(6, 10, r(8)) * Math.PI) / 180) * (W / n / 2), 0.7, 4.5); }
      } else { flatTop(0.3, a > 1500 ? 2 : 0); d.photo = 1; d.roof = pick(FLATR, r(6)); }
      d.wall = walls((hall ? 8 + r(2) * 3 : fac ? 9 + r(2) * 5 : 7 + r(2) * 2) + Math.min(5, Math.sqrt(a) * 0.03) - d.rise, 3.5);
      if (fac && !cut && r(9) < 0.55) d.stack = d.wall * 1.7 + 12;
      break;
    }
    case K.TANK: {
      const rad = Math.sqrt(a / Math.PI);
      d.win = WIN.NONE; d.mat = MAT.METAL; d.col = pick(TANKC, r(3)); d.lit = 0; d.one = true; d.photo = 0; d.roof = d.col.map((v) => v * 0.86);
      if (cut) d.form = 'flat'; else if (r(4) < 0.25 && rad < 14) { d.form = 'dome'; d.rise = rad * 0.5; } else { d.form = 'cone'; d.rise = Math.max(0.4, rad * 0.14); }
      d.wall = walls(rad < 4 ? 9 + r(2) * 12 : rad < 12 ? 7 + r(2) * 7 : 9 + r(2) * 8, 2.5);
      break;
    }
    case K.CARPARK:
      d.fl = 3.0; d.win = WIN.DECKS; d.mat = MAT.STONE; d.col = pick(CONCRETE, r(3)); d.bay = 8; d.lit = 0.95; d.warm = 0.6; flatTop(1.0, 1); d.photo = 1.3;
      d.wall = H((3 + Math.floor(r(2) * 3 + core * 2)) * 3.0 + 1.1);
      break;
    case K.CHURCH: {
      const big = Math.sqrt(a), tall = it.mapped && hh > 2.2 * big;                 // a height that is the steeple's
      d.win = WIN.TALL; d.bay = lerp(3.2, 4.2, r(3)); d.lit = 0.05; d.warm = 0.9; d.one = true;
      d.mat = R.side && a < 500 && r(4) < 0.45 ? MAT.SIDING : r(4) < R.brick + 0.12 ? MAT.BRICK : MAT.STONE; d.col = d.mat === MAT.SIDING ? C('#eeece6') : pick(d.mat === MAT.BRICK ? BRICK : STONE, r(5));
      d.roof = pick(SLATE.concat(SHINGLE), r(6)); d.photo = 0.55;
      if (simple && F.fill > 0.45) pitched(GABLE, lerp(40, 52, r(7)), 2, 13); else if (simple) { d.form = 'inset'; d.ins = Math.min(W * 0.3, 5); d.rise = d.ins * 0.9; }
      const wh = clamp(big * 0.42, 4.5, 15) * (0.9 + 0.3 * r(2));
      d.wall = it.mapped && !tall ? Math.max(3.5, hh - d.rise) : wh;
      if (!cut && a > 110 && (tall || r(9) < 0.85)) d.steeple = tall ? hh : 0;         // 0: its height is made up
      else d.steeple = -1;
      break;
    }
    case K.MOSQUE:
      d.win = WIN.TALL; d.bay = 3.6; d.lit = 0.08; d.warm = 0.8; d.one = true; d.mat = r(3) < 0.6 ? MAT.STUCCO : MAT.STONE; d.col = pick(PALE.concat(STONE), r(4)); flatTop(0.6, 0);
      d.wall = H(clamp(Math.sqrt(a) * 0.35, 5, 12)); d.dome = !cut && a > 60; d.domeC = pick(DOME, r(5));
      break;
    case K.TEMPLE:
      d.win = r(3) < 0.5 ? WIN.TALL : WIN.NONE; d.bay = 3.4; d.lit = 0.05; d.warm = 0.9; d.one = true; d.mat = r(4) < 0.5 ? MAT.STUCCO : MAT.SIDING; d.col = pick(RENDER.concat(STONE), r(5));
      d.roof = pick(R.roofs, r(6)); d.photo = 0.5;
      if (simple) { d.form = 'inset'; d.ins = Math.min(W * 0.3, 6); d.rise = d.ins * 0.62; }
      d.wall = walls(lerp(4, 8, r(2)) + d.rise, 3) ;
      break;
    case K.SCHOOL: {
      const nf = (a > 2500 ? 1 + (r(2) < 0.5 ? 1 : 0) : 2 + (r(2) < 0.4 ? 1 : 0)) + (dens > 0.35 ? 1 : 0);
      d.fl = 3.8; d.win = r(3) < 0.6 ? WIN.RIBBON : WIN.PUNCHED; d.bay = 3; d.lit = 0.05; d.warm = 0.4;
      d.mat = r(4) < R.brick * 1.2 + 0.1 ? MAT.BRICK : MAT.STONE; d.col = pick(d.mat === MAT.BRICK ? BRICK : PALE, r(5));
      if (simple && r(7) < 0.25 && W > 9) { d.form = 'inset'; d.ins = Math.min(4, W * 0.22); d.rise = d.ins * 0.5; d.roof = pick(R.roofs, r(8)); d.photo = 0.6; d.cope = 1; }
      else flatTop(0.6, 1 + (a > 2000 ? 2 : 0));
      d.wall = walls(nf * 3.8 + 0.8, 3.4);
      break;
    }
    case K.HOSPITAL:
      d.fl = 4.0; d.win = r(3) < 0.55 ? WIN.RIBBON : WIN.PUNCHED; d.bay = 3; d.gnd = GND.LOBBY; d.mat = r(4) < 0.5 ? MAT.STUCCO : MAT.STONE; d.col = pick(PALE, r(5)); d.lit = 0.55; d.warm = 0.35;
      flatTop(0.8, Math.min(3 + Math.floor(a / 1500), 8));
      d.wall = H((3 + Math.floor(r(2) * 3 + core * 3 + (a > 4000 ? 1 : 0))) * 4.0 + 1);
      break;
    case K.HOTEL:
      d.fl = 3.1; d.win = WIN.PUNCHED; d.bay = lerp(3.5, 4.0, r(3)); d.gnd = GND.LOBBY; d.lit = 0.45; d.warm = 0.85;
      d.mat = r(4) < R.brick ? MAT.BRICK : r(4) < 0.75 ? MAT.STUCCO : MAT.STONE; d.col = pick(d.mat === MAT.BRICK ? BRICK : d.mat === MAT.STUCCO ? RENDER : STONE, r(5));
      flatTop(0.7, 2); d.wall = H((3 + Math.floor(r(2) * 3 + core * 6)) * 3.1 + 1.0);
      break;
    case K.CIVIC:
      d.win = (it.pm >> 14) & 1 && !((it.pm >> 9) & 1) ? WIN.NONE : WIN.TALL; d.bay = 3.4; d.lit = 0.1; d.warm = 0.7; d.mat = MAT.STONE; d.col = pick(STONE, r(3));
      if (simple && r(4) < 0.45 && W > 9) { d.form = 'inset'; d.ins = Math.min(5, W * 0.2); d.rise = d.ins * 0.55; d.roof = r(5) < 0.2 ? C('#6f9a86') : pick(SLATE, r(6)); d.photo = 0.4; d.cope = 1; }
      else flatTop(0.8, a > 800 ? 1 : 0);
      d.wall = walls(9 + r(2) * 5 + core * 4, 4); d.fl = Math.max((d.wall - d.par) / 2, 3.2);
      break;
    case K.STADIUM:
      d.win = WIN.NONE; d.mat = MAT.STONE; d.col = pick(PALE.concat(CONCRETE), r(3)); d.lit = 0; d.one = true; d.roof = pick(SEATS, r(4)); d.photo = 1;
      d.form = cut ? 'flat' : 'bowl'; d.wall = H(clamp(10 + Math.sqrt(a) * 0.1, 12, 42));
      break;
    case K.HANGAR:
      d.win = WIN.NONE; d.gnd = GND.DOORS; d.bay = 12; d.mat = MAT.METAL; d.col = pick(METAL, r(3)); d.lit = 0.02; d.one = true; d.roof = pick(METALR, r(4)); d.photo = 0.6;
      if (simple && F.fill > 0.6 && W > 8) { d.form = 'strip'; d.prof = BARREL; d.rise = Math.min(W * 0.16, 8); } else flatTop(0.3, 0);
      d.wall = walls(clamp(6 + W * 0.2, 7, 24), 4);
      break;
    case K.TERMINAL:
      d.fl = 5; d.win = WIN.CURTAIN; d.gnd = GND.LOBBY; d.bay = 2.4; d.mat = r(3) < 0.7 ? MAT.GLASS : MAT.STONE; d.col = pick(d.mat === MAT.GLASS ? GLASS : PALE, r(4)); d.lit = 0.6; d.warm = 0.4; d.roof = pick(METALR, r(5)); d.photo = 0.7;
      if (simple && F.fill > 0.7 && L / W > 2 && W > 10) { d.form = 'strip'; d.prof = BARREL; d.rise = Math.min(4, W * 0.08); } else flatTop(0.6, 4);
      d.wall = walls(12 + r(2) * 6 + (a > 20000 ? 6 : 0), 5);
      break;
    case K.BARN:
      d.win = WIN.NONE; d.gnd = GND.DOORS; d.bay = 5; d.mat = r(3) < 0.5 ? MAT.SIDING : MAT.METAL; d.col = pick(BARNC, r(4)); d.lit = 0; d.one = true; d.roof = pick(METALR, r(5)); d.photo = 0.7;
      if (simple && F.fill > 0.6) pitched(r(6) < 0.3 ? GAMBREL : GABLE, lerp(24, 38, r(7)), 1.2, 5.5);
      d.wall = walls(3.5 + r(2) * 2.5 + Math.min(2, W * 0.08), 2.6);
      break;
    case K.CASTLE:
      d.win = WIN.TALL; d.bay = 5; d.mat = MAT.STONE; d.col = pick(STONE, r(3)).map((v) => v * 0.8); d.lit = 0.02; flatTop(1.2, 0); d.wall = H(9 + r(2) * 8); d.fl = d.wall / 2;
      break;
    case K.CANOPY:
      d.win = WIN.NONE; d.mat = MAT.METAL; d.col = pick(SIGN.concat(PALE), r(3)); d.lit = 0; d.one = true; d.roof = C('#e4e4e0'); d.photo = 0.3; d.form = 'canopy'; d.wall = H(5.2 + r(2));
      break;
    default: {                          // a building nothing is known about: shops and offices, low
      let nf = 1 + Math.round(core * 4 * (0.5 + r(2))); if (dens > 0.42) nf = Math.max(nf, R.urban[0] - 1);
      d.fl = 3.5; d.win = r(3) < 0.7 ? WIN.PUNCHED : WIN.RIBBON; d.gnd = it.shop || (dens > 0.3 && r(4) < 0.6) ? GND.SHOP : GND.NONE; d.lit = 0.12; d.warm = 0.5;
      d.mat = r(5) < R.brick * 0.9 + 0.05 ? MAT.BRICK : r(5) < 0.8 ? MAT.STUCCO : MAT.STONE; d.col = pick(d.mat === MAT.BRICK ? BRICK : d.mat === MAT.STUCCO ? RENDER : CONCRETE, r(6));
      flatTop(0.6, a > 400 ? 1 + (a > 1500 ? 1 : 0) : 0);
      d.wall = H(nf * 3.5 + 0.8 + r(7));
    }
  }
  // a part that starts above the ground has no ground floor of its own
  if (it.base > 0.5) { d.gnd = GND.NONE; }
  // one part of a building drawn in parts: the parts are its shape, so a flat top and nothing put on it
  if (it.whole) { if (d.form !== 'flat') { d.form = 'flat'; d.rise = 0; d.roof = pick(FLATR, r(21)); d.photo = 1; if (it.mapped) d.wall = hh; } d.par = 0; d.plant = 0; d.steeple = -1; d.dome = false; d.stack = 0; }
  // the map's own word on the walls
  const mc = mapColour(it.col);
  if (mc) {
    d.col = mc.c;
    if (mc.m === MAT.GLASS) { d.mat = MAT.GLASS; if (d.win !== WIN.NONE) { d.win = WIN.CURTAIN; d.bay = 1.5; } }
    else if (mc.m !== undefined) { if (d.mat === MAT.GLASS && d.win === WIN.CURTAIN) d.win = r(23) < 0.5 ? WIN.RIBBON : WIN.PUNCHED, d.bay = lerp(2.2, 3.2, r(22)); d.mat = mc.m; }
    else if (d.mat === MAT.GLASS) d.col = mc.c.map((v) => v * 0.6);
  } else { const j = 0.9 + 0.2 * r(30); d.col = d.col.map((v) => v * j); }
  d.wall = clamp(d.wall, 1.9, 1000);
  if (d.par > d.wall * 0.25) d.par = 0;
  // a roof photographed from above leans away from a tall building's outline: those get a made-up deck
  if (d.form === 'flat' || d.form === 'bowl') d.photo *= 1 - clamp((d.wall - 28) / 32, 0, 1) * (k === K.CARPARK || k === K.STADIUM ? 0.4 : 1);
  // whole storeys between the ground and the roof
  const gk = d.gnd === GND.SHOP ? 1.3 : d.gnd === GND.LOBBY ? 1.5 : 1, Hf = Math.max(d.wall - d.par, 2);
  if (d.win === WIN.TALL && d.one) d.fl = Hf / Math.max(1, Math.round(Hf / 7.5)); else if (d.one || d.win === WIN.NONE) d.fl = Hf; else if (k !== K.CIVIC && k !== K.CASTLE) { const n = gk === 1 ? Math.max(1, Math.round(Hf / d.fl)) : Math.max(0, Math.round(Hf / d.fl - gk)); d.fl = Hf / (n + (gk === 1 ? 0 : gk)); }
  // the highest point (for how big it looks from far off)
  d.top = d.wall + d.rise + d.crown + d.mast + (d.stack ? d.stack - d.wall : 0) + (d.steeple >= 0 && k === K.CHURCH ? (d.steeple || d.wall * 1.2 + 9) - d.wall : 0) + (d.dome ? d.wall * 1.6 + 6 : 0);
  return d;
}

// the plainest building there is: walls to its height and a flat top (what is built when the rest cannot be)
function plainDress(it) {
  const wall = it.mapped ? Math.max(it.h - it.base, 2.2) : 6;
  return { wall, fl: Math.min(wall, 3.2), win: WIN.PUNCHED, gnd: GND.NONE, mat: MAT.STUCCO, col: [0.45, 0.44, 0.42], roof: [0.3, 0.3, 0.3], photo: 1, form: 'flat', rise: 0, prof: null, F: it.F, par: 0, plant: 0, lit: 0.1, warm: 0.4, bay: 3, cope: 0, crown: 0, crownD: 0, mast: 0, top: wall, one: false };
}

/* ------------------------------------------------------------------ the arrays handed to the graphics card */
// Every corner carries: where it is; which way its surface faces; aBld = its height above the building's foot
// (5 cm, from 4 m below it), how far along its wall it is counted in window bays (roofs: metres along the ridge)
// with the kind of surface in the top two bits, and which line of the tile's style table it uses.
// A line of the table (16 bytes, four texels) is what all the corners of a building share: wall colour and how warm
// its lamps are; roof colour and how much of the photograph it takes; windows + 16 x ground floor + 128 x coping,
// storey height (10 cm), wall material, how many windows are lit; wall height (5 cm) and the building's number.
// Something on a building that is another colour (plant, a steeple, a dome) gets a line of its own.
const UNIT = 0.05, SW = 64;                 // (lines of the table to a row of the picture it is kept in)
class Out {
  constructor(n) {
    this.cap = n; this.n = 0; this.pos = new Float32Array(n * 3); this.nor = new Int8Array(n * 3); this.bld = new Uint16Array(n * 3);
    this.icap = n * 2; this.ni = 0; this.idx = new Uint32Array(this.icap);
    this.scap = 1024; this.ns = 0; this.sty = new Uint8Array(this.scap * 16); this.sid = 0; this.fresh = true;
    this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9];
    this.y0 = 0; this.H = 0; this.seed = 0; this._wc = [0, 0, 0, 0]; this._rc = [0, 0, 0, 0]; this.s0 = 0; this.s1 = 0; this.mat = 0; this.s3 = 0;
  }
  get wc() { return this._wc; } set wc(v) { this._wc = v; this.fresh = true; }
  get rc() { return this._rc; } set rc(v) { this._rc = v; this.fresh = true; }
  // a new building: its foot, wall height, number and style
  begin(y0, H, seed, s0, s1, mat, s3) { this.y0 = y0; this.H = H; this.seed = seed; this.s0 = s0; this.s1 = s1; this.mat = mat; this.s3 = s3; this.fresh = true; }
  line() {
    if (this.ns >= 65535) return;                    // (more lines than a corner can name: the rest share the last)
    if (this.ns >= this.scap) { this.scap *= 2; const B = new Uint8Array(this.scap * 16); B.set(this.sty); this.sty = B; }
    const q = this.ns * 16, S = this.sty, w = this._wc, r = this._rc;
    S[q] = w[0]; S[q + 1] = w[1]; S[q + 2] = w[2]; S[q + 3] = w[3]; S[q + 4] = r[0]; S[q + 5] = r[1]; S[q + 6] = r[2]; S[q + 7] = r[3];
    S[q + 8] = this.s0; S[q + 9] = this.s1; S[q + 10] = this.mat; S[q + 11] = this.s3; S[q + 12] = this.H & 255; S[q + 13] = this.H >> 8; S[q + 14] = this.seed & 255; S[q + 15] = this.seed >> 8;
    this.sid = this.ns++; this.fresh = false;
  }
  more() {
    const n = Math.ceil(this.cap * 1.6), g = (A, k) => { const B = new A.constructor(n * k); B.set(A); return B; };
    this.pos = g(this.pos, 3); this.nor = g(this.nor, 3); this.bld = g(this.bld, 3); this.cap = n;
  }
  // u: bays along a wall, or metres along a roof; surf: 0 wall with windows, 1 level roof, 2 sloping roof, 3 plain wall
  v(x, y, z, nx, ny, nz, u, surf) {
    if (this.n >= this.cap) this.more();
    if (this.fresh) this.line();
    const i = this.n, q = i * 3;
    this.pos[q] = x; this.pos[q + 1] = y; this.pos[q + 2] = z; this.nor[q] = Math.round(nx * 127); this.nor[q + 1] = Math.round(ny * 127); this.nor[q + 2] = Math.round(nz * 127);
    this.bld[q] = clamp(Math.round((y - this.y0 + 4) / UNIT), 0, 65535); this.bld[q + 1] = clamp(Math.round(u * (surf === 1 || surf === 2 ? 16 : 64)), 0, 16383) | (surf << 14); this.bld[q + 2] = this.sid;
    const lo = this.lo, hi = this.hi; if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z; if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
    return this.n++;
  }
  tri(a, b, c) { if (this.ni + 3 > this.icap) { this.icap = Math.ceil(this.icap * 1.6); const B = new Uint32Array(this.icap); B.set(this.idx); this.idx = B; } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  // colours are kept as square roots, which shares the 256 steps out better among the dark ones
  wallTone(c, warm = this._wc[3] / 255) { this.wc = [Math.round(Math.sqrt(clamp(c[0], 0, 1)) * 255), Math.round(Math.sqrt(clamp(c[1], 0, 1)) * 255), Math.round(Math.sqrt(clamp(c[2], 0, 1)) * 255), Math.round(clamp(warm, 0, 1) * 255)]; }
  roofTone(c, photo) { this.rc = [Math.round(Math.sqrt(clamp(c[0], 0, 1)) * 255), Math.round(Math.sqrt(clamp(c[1], 0, 1)) * 255), Math.round(Math.sqrt(clamp(c[2], 0, 1)) * 255), Math.round(clamp(photo, 0, 1) * 255)]; }
  // the table as the picture the graphics card is given: SW lines to a row
  table() { const rows = Math.max(1, Math.ceil(this.ns / SW)), T = new Uint8Array(rows * SW * 16); T.set(this.sty.subarray(0, this.ns * 16)); return { data: T, width: SW * 4, height: rows }; }
}

// a flat piece with three or four corners, lit as one face, turned to face up (or outwards, if it stands upright)
function face(o, pts, surf, u = 0) {
  const a = pts[0], b = pts[1], c = pts[2];
  let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
  const flip = ny < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  nx /= l; ny /= l; nz /= l;
  const v0 = o.n; for (const p of pts) o.v(p[0], p[1], p[2], nx, ny, nz, p[3] ?? u, surf);
  if (!flip) { o.tri(v0, v0 + 1, v0 + 2); if (pts.length > 3) o.tri(v0, v0 + 2, v0 + 3); } else { o.tri(v0, v0 + 2, v0 + 1); if (pts.length > 3) o.tri(v0, v0 + 3, v0 + 2); }
}
// corners already put down (from v0 on, in the order of `flat`), joined into triangles that face up (or down)
function mesh(o, flat, holeAt, v0, down = false) {
  const t = earcut(flat, holeAt);
  for (let q = 0; q + 2 < t.length; q += 3) {
    const a = t[q], b = t[q + 1], c = t[q + 2], cr = (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[c * 2] - flat[a * 2]) * (flat[b * 2 + 1] - flat[a * 2 + 1]);
    // seen from above, with south down the page, the front of a roof is the anticlockwise side
    if ((cr > 0) !== down) o.tri(v0 + a, v0 + c, v0 + b); else o.tri(v0 + a, v0 + b, v0 + c);
  }
}
function deck(o, P, holes, y, surf, down = false) {
  const flat = P.slice(), holeAt = []; for (const h of holes) { holeAt.push(flat.length / 2); for (let i = 0; i < h.length; i++) flat.push(h[i]); }
  const v0 = o.n; for (let i = 0; i < flat.length; i += 2) o.v(flat[i], y, flat[i + 1], 0, down ? -1 : 1, 0, 0, surf);
  mesh(o, flat, holeAt, v0, down);
}
// Walls round a ring, from yBot up to `top` (a height, or the roof's height over any spot). An outer ring runs
// clockwise on the page, so the outside is to the left of the way round; a courtyard's ring runs the other way,
// and the same rule faces its walls into the yard.
//   bay: the width windows are spaced at (the wall is given a whole number of them); br, F: lines across the
//   building where the roof over the wall changes slope; skip: walls that are not to be drawn (a tile's edge)
function walls(o, P, yBot, top, { bay = 0, surf = 0, br = null, F = null, skip = null } = {}) {
  const n = P.length / 2, fn = typeof top === 'function';
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.02 || (skip && skip(ax, az, bx, bz))) continue;
    const nx = dz / len, nz = -dx / len;
    let nb = bay ? Math.max(1, Math.round(len / bay)) : 0, sf = surf;
    if (bay && len < bay * 0.6) { nb = 0; if (sf === 0) sf = 3; }                 // too short a wall for a window
    let ts = null;
    if (fn && br) { const da = ax * F.bx + az * F.bz, db = bx * F.bx + bz * F.bz; if (Math.abs(db - da) > 1e-6) for (const d of br) { const t = (d - da) / (db - da); if (t > 0.002 && t < 0.998) (ts ??= [0, 1]).push(t); } if (ts) ts.sort((p, q) => p - q); }
    ts ??= [0, 1];
    for (let q = 0; q + 1 < ts.length; q++) {
      const t0 = ts[q], t1 = ts[q + 1], x0 = ax + dx * t0, z0 = az + dz * t0, x1 = ax + dx * t1, z1 = az + dz * t1, y0 = fn ? top(x0, z0) : top, y1 = fn ? top(x1, z1) : top;
      const aT = o.v(x0, y0, z0, nx, 0, nz, nb * t0, sf), aB = o.v(x0, yBot, z0, nx, 0, nz, nb * t0, sf), bB = o.v(x1, yBot, z1, nx, 0, nz, nb * t1, sf), bT = o.v(x1, y1, z1, nx, 0, nz, nb * t1, sf);
      o.tri(aT, bB, aB); o.tri(aT, bT, bB);
    }
  }
}
// the sloping band between two rings with the same number of corners (a parapet's inside, a mansard, a bowl of seats)
function band(o, A, yA, B, yB, surf, shared = false) {
  const n = A.length / 2;
  if (shared) {
    // each corner once, facing between the two pieces that meet at it (enough for a narrow band)
    const N = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ex = A[j * 2] - A[i * 2], ez = A[j * 2 + 1] - A[i * 2 + 1], fx = B[i * 2] - A[i * 2], fy = yB - yA, fz = B[i * 2 + 1] - A[i * 2 + 1]; let nx = -ez * fy, ny = ez * fx - ex * fz, nz = ex * fy; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l); }
    const v0 = o.n;
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const h = (i + n - 1) % n; let nx = N[i * 3] + N[h * 3], ny = N[i * 3 + 1] + N[h * 3 + 1], nz = N[i * 3 + 2] + N[h * 3 + 2]; const l = Math.hypot(nx, ny, nz) || 1; const R = r ? B : A; o.v(R[i * 2], r ? yB : yA, R[i * 2 + 1], nx / l, ny / l, nz / l, 0, surf); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = v0 + i, b = v0 + j, c = v0 + n + j, e = v0 + n + i, cr = (A[j * 2] - A[i * 2]) * (B[j * 2 + 1] - A[i * 2 + 1]) - (B[j * 2] - A[i * 2]) * (A[j * 2 + 1] - A[i * 2 + 1]); if (cr > 0) { o.tri(a, c, b); o.tri(a, e, c); } else { o.tri(a, b, c); o.tri(a, c, e); } }
    return;
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(o, [[A[i * 2], yA, A[i * 2 + 1]], [A[j * 2], yA, A[j * 2 + 1]], [B[j * 2], yB, B[j * 2 + 1]], [B[i * 2], yB, B[i * 2 + 1]]], surf); }
}
function cone(o, P, y, cx, cz, yTop, surf) {
  const n = P.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(o, [[P[i * 2], y, P[i * 2 + 1]], [P[j * 2], y, P[j * 2 + 1]], [cx, yTop, cz]], surf); }
}
// a dome over a ring: the ring drawn in towards its middle as it rises
function dome(o, P, y, cx, cz, rise, surf) {
  let prev = P, py = y;
  for (const t of [0.34, 0.64, 0.86]) {
    const k = Math.cos((t * Math.PI) / 2), yy = y + rise * Math.sin((t * Math.PI) / 2), Q = []; for (let i = 0; i < P.length; i += 2) Q.push(cx + (P[i] - cx) * k, cz + (P[i + 1] - cz) * k);
    band(o, prev, py, Q, yy, surf); prev = Q; py = yy;
  }
  cone(o, prev, py, cx, cz, y + rise, surf);
}
// a block standing on something (plant on a roof, a tower, a chimney): its walls and its top
function prism(o, P, y0, y1, wallSurf, topSurf, bay = 0) { walls(o, P, y0, y1, { surf: wallSurf, bay }); deck(o, P, [], y1, topSurf); }

// a roof that is one shape pulled along the building (gable, barrel, sawtooth ...), and how high it is over any spot
const profAt = (prof, f) => { if (f <= prof[0][0]) return prof[0][1]; for (let i = 0; i + 1 < prof.length; i++) { const p = prof[i], q = prof[i + 1]; if (f <= q[0]) return p[1] + ((q[1] - p[1]) * (f - p[0])) / Math.max(q[0] - p[0], 1e-6); } return prof[prof.length - 1][1]; };
function stripRoof(o, P, F, prof, rise, top) {
  const hw = F.W / 2;
  for (let i = 0; i + 1 < prof.length; i++) {
    const f0 = prof[i][0], z0 = prof[i][1], f1 = prof[i + 1][0], z1 = prof[i + 1][1]; if (f1 - f0 < 1e-4) continue;
    const dA = F.mid + f0 * hw, dB = F.mid + f1 * hw;
    let Q = clipHalf(P, F.bx, F.bz, dA, 1); if (Q.length >= 6) Q = clipHalf(Q, F.bx, F.bz, dB, -1); if (Q.length < 6) continue;
    const slope = (rise * (z1 - z0)) / (dB - dA), l = Math.hypot(slope, 1), nx = (-F.bx * slope) / l, nz = (-F.bz * slope) / l, v0 = o.n;
    for (let j = 0; j < Q.length; j += 2) { const d = Q[j] * F.bx + Q[j + 1] * F.bz; o.v(Q[j], top + rise * (z0 + ((z1 - z0) * (d - dA)) / (dB - dA)), Q[j + 1], nx, 1 / l, nz, Q[j] * F.ax + Q[j + 1] * F.az - F.s0, 2); }
    mesh(o, Q, [], v0);
  }
}
// four slopes over a four-cornered house: two long ones up to a ridge, a triangle at each end
function hipRoof(o, P, F, rise, top) {
  const run = Math.min(F.W / 2, F.L / 2), pt = (s) => [s * F.ax + F.mid * F.bx, top + rise, s * F.az + F.mid * F.bz], r0 = pt(F.s0 + run), r1 = pt(F.s1 - run), one = F.L - 2 * run < 0.05;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, a = [P[i * 2], top, P[i * 2 + 1]], b = [P[j * 2], top, P[j * 2 + 1]];
    const sa = a[0] * F.ax + a[2] * F.az, sb = b[0] * F.ax + b[2] * F.az, ra = sa < F.sm ? r0 : r1, rb = sb < F.sm ? r0 : r1;
    if (one || ra === rb) face(o, [a, b, ra], 2); else face(o, [a, b, rb, ra], 2);
  }
}

/* ------------------------------------------------------------------ one building */
// near: with the small things on it (parapet, plant); lite: the lower levels of detail, where a block of flats keeps a flat top
function emit(o, it, near, lite = false) {
  const d = it.d, P = it.P, Hs = it.Hs, F = d.F, base = it.base > 0.5 ? it.base : 0, yB = base > 0 ? base : -3, top = base + d.wall;
  const onX = (v) => Math.abs(Math.abs(v) - it.hx) < 0.02, onZ = (v) => Math.abs(Math.abs(v) - it.hz) < 0.02;
  // a wall along the cut at the tile's edge is no wall: the building goes on in the next tile
  const skip = it.cut ? (ax, az, bx, bz) => (onX(ax) && onX(bx) && ax * bx > 0) || (onZ(az) && onZ(bz) && az * bz > 0) : null;
  o.begin(base, clamp(Math.round(d.wall / UNIT), 0, 65535), Math.floor(it.seed * 65535), d.win + 16 * d.gnd + 128 * d.cope, clamp(Math.round(d.fl * 10), 20, 255), d.mat, Math.round(clamp(d.lit, 0, 1) * 255));
  o.wallTone(d.col, d.warm); o.roofTone(d.roof, d.photo);
  const bay = d.win === WIN.NONE && d.gnd === GND.NONE ? 0 : d.bay, W0 = { bay, skip };
  const plain = (c, f) => { const wc = o.wc, rc = o.rc; o.wallTone(c); o.roofTone(c.map((v) => v * 0.8), 0); f(); o.wc = wc; o.rc = rc; };
  const spot = (x, z, m = 0) => inside(P, x, z) && !Hs.some((h) => inside(h, x, z)) && (!m || [[m, 0], [-m, 0], [0, m], [0, -m]].every(([u, v]) => inside(P, x + u, z + v)));
  const at = (s, dd) => [s * F.ax + dd * F.bx, s * F.az + dd * F.bz];
  let form = d.form, I = null;
  if (form === 'inset' && lite && it.kind === K.FLATS) form = 'flat';
  if (form === 'inset') { I = inset(P, d.ins); if (!I) form = 'flat'; }
  if (form === 'hip' && P.length !== 8) form = 'flat';
  if (form === 'flat' || form === 'canopy') {
    const can = form === 'canopy', y0 = can ? top - 0.9 : yB;
    for (const h of [P, ...Hs]) walls(o, h, y0, top, can ? { surf: 3 } : W0);
    const In = near && d.par > 0 && !Hs.length ? inset(P, 0.45) : null;
    if (In) { band(o, P, top, In, top - d.par, 3, true); deck(o, In, [], top - d.par, 1); } else deck(o, P, Hs, top, 1);
    if (can) deck(o, P, Hs, y0, 3, true);
  } else if (form === 'strip') {
    const hw = F.W / 2, roofY = (x, z) => top + d.rise * profAt(d.prof, (x * F.bx + z * F.bz - F.mid) / hw);
    walls(o, P, yB, roofY, { bay, skip, F, br: d.prof.slice(1, -1).map((p) => F.mid + p[0] * hw) });
    stripRoof(o, P, F, d.prof, d.rise, top);
  } else if (form === 'hip') {
    walls(o, P, yB, top, W0); hipRoof(o, P, F, d.rise, top);
  } else if (form === 'inset') {
    walls(o, P, yB, top, W0); band(o, P, top, I, top + d.rise, 2, !near);         // (from far off its corners are shared: half as many)
    const v0 = o.n; for (let i = 0; i < I.length; i += 2) o.v(I[i], top + d.rise, I[i + 1], 0, 1, 0, 0, 2); mesh(o, I, [], v0);
  } else if (form === 'cone' || form === 'dome') {
    walls(o, P, yB, top, { surf: 3 });
    let cx = 0, cz = 0; for (let i = 0; i < P.length; i += 2) { cx += P[i]; cz += P[i + 1]; } cx /= P.length / 2; cz /= P.length / 2;
    if (form === 'cone') cone(o, P, top, cx, cz, top + d.rise, 2); else dome(o, P, top, cx, cz, d.rise, 2);
  } else if (form === 'bowl') {
    // seats sloping down from the top of the outer wall to the edge of the field, and the field itself (from the photograph)
    const low = base + 1.5, seats = () => { o.roofTone(d.roof, 0); };
    if (Hs.length) {
      walls(o, P, yB, top, { surf: 3 }); for (const h of Hs) walls(o, h, yB, low, { surf: 3 });
      const flat = P.slice(), holeAt = []; for (const h of Hs) { holeAt.push(flat.length / 2); for (let i = 0; i < h.length; i++) flat.push(h[i]); }
      const t = earcut(flat, holeAt), n0 = P.length / 2, pt = (i) => [flat[i * 2], i < n0 ? top : low, flat[i * 2 + 1]];
      seats(); for (let q = 0; q + 2 < t.length; q += 3) face(o, [pt(t[q]), pt(t[q + 1]), pt(t[q + 2])], 2);
      o.roofTone(d.roof, d.photo);
    } else {
      const In = inset(P, clamp(F.W * 0.28, 6, 48));
      walls(o, P, yB, top, { surf: 3 });
      if (In) { seats(); band(o, P, top, In, low, 2); o.roofTone(d.roof, 1); deck(o, In, [], low, 1); o.roofTone(d.roof, d.photo); } else deck(o, P, [], top, 1);
    }
  }
  if (it.cut) return;
  // --- what stands on it
  const grey = [0.33, 0.34, 0.35];
  if (d.crown > 0) { const Cn = inset(P, d.crownD); if (Cn) plain(d.mat === MAT.GLASS ? d.col.map((v) => v * 1.3 + 0.03) : d.col, () => prism(o, Cn, top - d.par, top + d.crown, 3, 1)); else d.mast = 0; }
  if (d.mast > 0) { const [x, z] = at(F.sm, F.mid); if (spot(x, z)) plain([0.5, 0.5, 0.52], () => prism(o, circle(x, z, 0.45, 5), top, top + d.crown + d.mast, 3, 1)); }
  if (near && d.plant > 0 && form === 'flat' && !(d.crown > 0)) {
    // air handlers, lift and stair heads: boxes on the deck, clear of its edge
    plain(grey, () => {
      for (let i = 0, put = 0; i < d.plant * 5 && put < d.plant; i++) {
        const s = lerp(F.s0, F.s1, 0.15 + 0.7 * rnd(it.seed, 40 + i * 3)), dd = lerp(F.d0, F.d1, 0.15 + 0.7 * rnd(it.seed, 41 + i * 3)), sz = rnd(it.seed, 42 + i * 3);
        const hs = lerp(0.9, Math.max(1, Math.min(3.2, F.L * 0.14)), sz), hd = lerp(0.8, Math.max(0.9, Math.min(2.4, F.W * 0.14)), fract(sz * 7.3)), [x, z] = at(s, dd);
        if (!spot(x, z, Math.max(hs, hd) + 0.7)) continue;
        prism(o, boxRing(F, s, dd, hs, hd), top - d.par, top - d.par + lerp(1.1, 3.0, fract(sz * 3.7)), 3, 1); put++;
      }
    });
  }
  if (near && d.chim && (form === 'strip' || form === 'hip')) {
    const s = lerp(F.s0, F.s1, 0.25 + 0.5 * rnd(it.seed, 80)), dd = F.mid + (rnd(it.seed, 81) - 0.5) * F.W * 0.3, [x, z] = at(s, dd);
    if (spot(x, z, 0.7)) plain(d.mat === MAT.BRICK ? d.col : pick(BRICK, rnd(it.seed, 82)), () => prism(o, boxRing(F, s, dd, 0.32, 0.45), top, top + d.rise + 0.8, 3, 1));
  }
  if (d.stack) { const [x, z] = at(lerp(F.s0, F.s1, 0.12 + 0.76 * rnd(it.seed, 50)), lerp(F.d0, F.d1, 0.2 + 0.6 * rnd(it.seed, 51))); if (spot(x, z, 2)) plain(rnd(it.seed, 52) < 0.6 ? pick(BRICK, rnd(it.seed, 53)) : [0.55, 0.55, 0.54], () => prism(o, circle(x, z, lerp(1.0, 1.7, rnd(it.seed, 54)), 8), top, base + d.stack, 3, 1)); }
  if (it.kind === K.CHURCH && d.steeple >= 0) {
    // a tower at one end of the nave, with a spire
    const tw = clamp(F.W * 0.36, 2.6, 6.5) / 2, end = rnd(it.seed, 60) < 0.5 ? -1 : 1;
    for (const e of [end, -end]) {
      const s = e < 0 ? F.s0 + tw + 0.2 : F.s1 - tw - 0.2, [x, z] = at(s, F.mid); if (!spot(x, z, tw * 0.9)) continue;
      const peak = base + (d.steeple || d.wall * 1.2 + 9 + rnd(it.seed, 61) * 8), spire = Math.min(tw * lerp(2.4, 5, rnd(it.seed, 62)), (peak - top) * 0.6), sh = peak - spire, R = boxRing(F, s, F.mid, tw, tw);
      walls(o, R, top - 0.5, sh, { surf: 3 }); const rc = o.rc; o.roofTone(d.roof, 0); cone(o, R, sh, x, z, peak, 2); o.rc = rc; break;
    }
  }
  if (d.dome) {
    const rad = clamp(Math.min(F.W, F.L) * 0.32, 2.2, 14), [x, z] = at(F.sm, F.mid);
    if (spot(x, z, rad * 0.8)) { const R = circle(x, z, rad, 12); plain(d.col, () => walls(o, R, top - d.par, top + 1.2, { surf: 3 })); const rc = o.rc; o.roofTone(d.domeC, 0); dome(o, R, top + 1.2, x, z, rad * 0.95, 2); o.rc = rc; }
    const mh = base + d.wall * 2.3 + 7, mr = lerp(0.8, 1.3, rnd(it.seed, 70));
    for (let i = 0, put = 0; i < 4 && put < (it.a > 900 ? 2 : 1); i++) {
      const [u, v] = [[0, 0], [1, 1], [0, 1], [1, 0]][i], [mx, mz] = at(lerp(F.s0, F.s1, u ? 0.93 : 0.07), lerp(F.d0, F.d1, v ? 0.9 : 0.1)); if (!spot(mx, mz, mr)) continue;
      const R = circle(mx, mz, mr, 8); plain(d.col, () => walls(o, R, top - d.par, mh, { surf: 3 })); const rc = o.rc; o.roofTone(d.domeC, 0); cone(o, R, mh, mx, mz, mh + mr * 4, 2); o.rc = rc; put++;
    }
  }
}

// Where a tile's edge cuts an outline (r whole, c what is left inside the tile): a spot on the cut, and one number
// made from where on the Earth's grid that spot is. The tile on the other side works out the same two.
function cutOf(r, c, E, gx, gy) {
  for (const [cx, cy] of [[0, 0], [E, 0], [0, E], [E, E]]) if (inside(r, cx, cy)) return { key: ih(gx + cx, gy + cy), px: cx, py: cy };       // it covers a corner of the tile
  let onX = 0, onY = 0, sx = 0, sy = 0, lx = 0, ly = 0;
  for (let i = 0; i < c.length; i += 2) { if (c[i] === 0 || c[i] === E) { onX++; sy += c[i + 1]; lx = c[i]; } else if (c[i + 1] === 0 || c[i + 1] === E) { onY++; sx += c[i]; ly = c[i + 1]; } }
  if (onX >= onY && onX) { const py = Math.round(sy / onX / 16) * 16; return { key: ih(gx + lx, Math.round((gy + py) / 128) + 77777), px: lx, py }; }
  if (onY) { const px = Math.round(sx / onY / 16) * 16; return { key: ih(Math.round((gx + px) / 128) + 33333, gy + ly), px, py: ly }; }
  return null;
}

/* ------------------------------------------------------------------ a tile's buildings */
// feats: { building, landuse, poi, aeroway } as lists of { type, props, rings }; extent: the tile's own grid (4096);
// width: the tile's size on the ground in metres, [east-west, north-south] (they differ a little); where: the tile's column and row (x, y) and its middle (lat, lon);
// least: 0 for everything; otherwise only buildings that look at least that big from the air (metres), and without
// the small things on them; fine: false to leave those small things (parapets, roof plant) off the near ones too
export function buildings(feats, extent, width, least, where = {}, fine = true) {
  const far = least > 0;
  const wx = Array.isArray(width) ? width[0] : width, wz = Array.isArray(width) ? width[1] : width;
  const E = extent || 4096, kx = wx / E, kz = wz / E, hx = wx / 2, hz = wz / 2, M = 64, list0 = feats.building;
  if (!list0 || !list0.length) return null;
  const R = region(where.lat ?? 40, where.lon ?? 0), gx = (where.x ?? 0) * E, gy = (where.y ?? 0) * E;
  R.chim = Math.abs(where.lat ?? 40) > 33 ? 0.5 : 0.12;               // how many houses have a chimney
  // --- the outlines
  const items = [], whole = [];
  for (const f of list0) {
    if (f.type !== 3) continue;
    // (no building is over a kilometre tall, whatever the map says; one that starts above its own top starts at the ground)
    const p = f.props, hid = !!p.hide_3d, h = clamp(+p.render_height || 0, 0, 1000); let base = clamp(+p.render_min_height || 0, 0, 1000); if (base >= h - 0.5) base = 0;
    let cur = null;
    for (const r of f.rings) {
      if (r.length >= 4 && r[0] === r[r.length - 2] && r[1] === r[r.length - 1]) r.length -= 2;
      if (r.length < 6) continue;
      const a = area2(r);
      if (a > 0) { cur = { outer: r, holes: [], h, base, col: p.colour || null, mapped: !(h >= 4.99 && h <= 5.01 && base === 0) && h > 0 }; (hid ? whole : items).push(cur); } else if (a < 0 && cur) cur.holes.push(r);
    }
  }
  const all = items.length, kept = [];
  for (const it of items) {
    const r = it.outer, n = r.length / 2; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, sx = 0, sy = 0;
    for (let i = 0; i < r.length; i += 2) { const x = r[i], y = r[i + 1]; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 - x0 <= M && y1 - y0 <= M) { if (sx < 0 || sx >= n * E || sy < 0 || sy >= n * E) continue; }          // small: whole in both tiles; the one its middle is in draws it
    else if (x0 < 0 || y0 < 0 || x1 > E || y1 > E) {
      if (x1 <= 0 || y1 <= 0 || x0 >= E || y0 >= E) continue;
      const c = clipBox(r, E); if (c.length < 6 || area2(c) <= 0) continue;
      const cu = cutOf(r, c, E, gx, gy);
      if (cu) { it.cut = true; it.seed = cu.key; it.px = cu.px; it.py = cu.py; }
      it.outer = c; it.holes = it.holes.map((hl) => clipBox(hl, E)).filter((hl) => hl.length >= 6 && area2(hl) < 0);
    }
    it.x0 = x0; it.y0 = y0; it.x1 = x1; it.y1 = y1; it.ux = sx / n; it.uy = sy / n; it.pm = 0;
    if (it.seed == null) it.seed = ih(Math.round(gx + it.ux), Math.round(gy + it.uy));
    kept.push(it);
  }
  if (!kept.length) return null;
  // --- each one's size and shape, in metres from the tile's middle
  for (const it of kept) {
    const r = it.outer, P = new Array(r.length); let per = 0, cx = 0, cz = 0;
    for (let i = 0; i < r.length; i += 2) { P[i] = r[i] * kx - hx; P[i + 1] = r[i + 1] * kz - hz; cx += P[i]; cz += P[i + 1]; }
    for (let i = 0, n = P.length, j = n - 2; i < n; j = i, i += 2) per += Math.hypot(P[i] - P[j], P[i + 1] - P[j + 1]);
    it.P = P; it.n = r.length / 2; it.cx = cx / it.n; it.cz = cz / it.n; it.hx = hx; it.hz = hz;
    it.Hs = it.holes.map((hl) => { const Q = new Array(hl.length); for (let i = 0; i < hl.length; i += 2) { Q[i] = hl[i] * kx - hx; Q[i + 1] = hl[i + 1] * kz - hz; } return Q; });
    let a = area2(P) / 2; for (const Q of it.Hs) a += area2(Q) / 2;
    it.a = Math.max(a, 0.5); it.compact = (4 * Math.PI * (area2(P) / 2)) / Math.max(per * per, 1e-6);
    it.F = frameOf(P); it.F.fill = clamp(area2(P) / 2 / (it.F.L * it.F.W), 0, 1);
  }
  // --- walls shared with a neighbour (corners that two outlines both have)
  const seen = new Map(), keyOf = (x, y) => (Math.round(x) + 4096) * 16384 + Math.round(y) + 4096;
  kept.forEach((it, i) => { const r = it.outer; for (let j = 0; j < r.length; j += 2) { const q = keyOf(r[j], r[j + 1]), w = seen.get(q); if (w === undefined) seen.set(q, i); else if (w !== i) seen.set(q, -1); } });
  for (const it of kept) {
    const r = it.outer, n = r.length; let len = 0, per = 0, c = 0, s = 0;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const dx = (r[i] - r[j]) * kx, dy = (r[i + 1] - r[j + 1]) * kz, l = Math.hypot(dx, dy); per += l;
      if (seen.get(keyOf(r[i], r[i + 1])) === -1 && seen.get(keyOf(r[j], r[j + 1])) === -1) { len += l; const a = Math.atan2(dy, dx) * 2; c += l * Math.cos(a); s += l * Math.sin(a); }
    }
    it.party = len / Math.max(per, 1e-6); it.partyTh = len > 0 ? Math.atan2(s, c) / 2 : null;
  }
  // --- how built-up it is round about, and how tall what has been measured there is
  const GN = 16, cov = new Float32Array(GN * GN), tall = new Float32Array(GN * GN), cellOf = (it) => clamp(Math.floor((it.uy / E) * GN), 0, GN - 1) * GN + clamp(Math.floor((it.ux / E) * GN), 0, GN - 1);
  for (const it of kept) { const c = cellOf(it); cov[c] += it.a; if (it.mapped) tall[c] = Math.max(tall[c], it.h - it.base); }
  const cellA = (wx / GN) * (wz / GN), dens = new Float32Array(GN * GN), tallN = new Float32Array(GN * GN);
  for (let y = 0; y < GN; y++) for (let x = 0; x < GN; x++) {
    let s = 0, w = 0, t = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= GN || Y >= GN) continue; const ww = u || v ? 0.6 : 1; s += Math.min(cov[Y * GN + X] / cellA, 1) * ww; w += ww; t = Math.max(t, tall[Y * GN + X] * (u || v ? 0.7 : 1)); }
    dens[y * GN + x] = s / w; tallN[y * GN + x] = t;
  }
  // --- the land each stands on
  const lands = [];
  for (const f of feats.landuse || []) {
    const c = LAND[f.props.class]; if (!c || f.type !== 3) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of f.rings) for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < y0) y0 = r[i + 1]; if (r[i + 1] > y1) y1 = r[i + 1]; }
    lands.push({ c, rings: f.rings, x0, y0, x1, y1 });
  }
  lands.sort((a, b) => a.c - b.c);
  const within = (L, x, y) => { if (x < L.x0 || x > L.x1 || y < L.y0 || y > L.y1) return false; let c = false; for (const r of L.rings) if (inside(r, x, y)) c = !c; return c; };
  const landAt = (x, y) => { for (const L of lands) if (within(L, x, y)) return L.c; return 0; };
  const fields = [];
  for (const f of feats.aeroway || []) { if (f.type !== 3 || !/^(aerodrome|apron|heliport)$/.test(f.props.class || '')) continue; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of f.rings) for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < y0) y0 = r[i + 1]; if (r[i + 1] > y1) y1 = r[i + 1]; } fields.push({ rings: f.rings, x0, y0, x1, y1 }); }
  // --- the markers inside each (a building drawn as parts: a marker in its whole outline counts for every part)
  const CELL = 256, GW = Math.ceil((E + 2 * M) / CELL), grid = new Map();
  const cells = (x0, y0, x1, y1, f) => { for (let y = Math.floor((y0 + M) / CELL); y <= Math.floor((y1 + M) / CELL); y++) for (let x = Math.floor((x0 + M) / CELL); x <= Math.floor((x1 + M) / CELL); x++) f(y * GW + x); };
  kept.forEach((it) => { if (!it.cut) cells(it.x0, it.y0, it.x1, it.y1, (c) => { let g = grid.get(c); if (!g) grid.set(c, (g = [])); g.push(it); }); });
  for (const w of whole) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const r = w.outer; for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < y0) y0 = r[i + 1]; if (r[i + 1] > y1) y1 = r[i + 1]; }
    w.x0 = x0; w.y0 = y0; w.x1 = x1; w.y1 = y1; w.pm = 0; w.hmax = 0; w.a = (area2(r) / 2) * kx * kz;
    // where all its parts stand, and their one number: from the cut where a tile's edge crosses it (so both tiles agree)
    const cu = x0 < 0 || y0 < 0 || x1 > E || y1 > E ? cutOf(r, clipBox(r, E), E, gx, gy) : null;
    if (cu) { w.seed = cu.key; w.px = cu.px; w.py = cu.py; }
    else { w.px = (x0 + x1) / 2; w.py = (y0 + y1) / 2; w.seed = ih(Math.round(w.h * 8) + Math.round(w.base * 8) * 4099, Math.floor((gx + w.px) / 1024) * 65536 + Math.floor((gy + w.py) / 1024)); }
  }
  const note = (t, code) => { if (code >= 20) { if (code === 20) t.shop = true; else if (code === 21) t.off = true; else t.live = true; } else t.pm |= 1 << code; };
  for (const f of feats.poi || []) {
    if (f.type !== 1 || !f.rings.length) continue;
    const code = markerKind(f.props.class, f.props.subclass); if (!code) continue;
    const x = f.rings[0][0], y = f.rings[0][1], g = grid.get(Math.floor((y + M) / CELL) * GW + Math.floor((x + M) / CELL));
    if (g) for (const it of g) if (x >= it.x0 && x <= it.x1 && y >= it.y0 && y <= it.y1 && inside(it.outer, x, y) && !it.holes.some((h) => inside(h, x, y))) note(it, code);
    for (const w of whole) if (x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1 && inside(w.outer, x, y)) note(w, code);
  }
  // --- what each is, and how it is dressed
  for (const it of kept) {
    const c = cellOf(it); it.dens = dens[c]; it.tallNear = tallN[c];
    const qx = it.cut ? it.px : it.ux, qy = it.cut ? it.py : it.uy;
    it.lu = landAt(qx, qy); it.air = fields.some((L) => within(L, qx, qy)); it.rural = it.dens < 0.02 && !it.lu;
    if (it.cut) { it.pm = 0; it.shop = it.off = it.live = false; }
    for (const w of whole) if (qx >= w.x0 && qx <= w.x1 && qy >= w.y0 && qy <= w.y1 && inside(w.outer, qx, qy)) { it.whole = w; if (it.mapped) w.hmax = Math.max(w.hmax, it.h); break; }
  }
  let bad = 0;
  for (const it of kept) {
    // a part of a building drawn in parts: dressed as the whole is, by the height of its tallest part
    const w = it.whole;
    if (w) { it.seed = w.seed; it.top = w.hmax; it.wa = w.a; if (!it.cut) { it.pm |= w.pm; it.shop ||= w.shop; it.off ||= w.off; it.live ||= w.live; } }
    try { it.kind = classify(it); it.d = dress(it, R); } catch (e) { it.kind = K.GEN; it.d = plainDress(it); bad++; }
    // how big it looks from the air, in metres (one cut by the tile's edge is large, and both parts must agree)
    it.score = Math.max(it.d.top * 1.15, it.cut ? 40 : Math.sqrt(it.a) * 0.9);
  }
  let list = far ? kept.filter((it) => it.score >= least) : kept;
  if (!list.length) return null;
  list.sort((a, b) => b.score - a.score);
  // --- the triangles, the largest building first
  let guess = 0; for (const it of list) guess += it.n * 9 + 24;
  const o = new Out(guess), count = list.length, ends = new Uint32Array(count), scores = new Float32Array(count), spans = new Uint32Array(count * 2), at = new Float32Array(count * 3), kinds = new Uint8Array(count);
  list.forEach((it, bi) => {
    const v0 = o.n, i0 = o.ni, s0 = o.ns, back = () => { o.n = v0; o.ni = i0; o.ns = s0; o.fresh = true; };
    try { emit(o, it, !far && fine, !fine); }
    catch (e) { back(); bad++; try { it.d = plainDress(it); emit(o, it, false, true); } catch (e2) { back(); } }
    let reach = 0, fx = it.cx, fz = it.cz; const w = it.whole;
    if (w || it.cut) { fx = ((w ? w.px : it.px) + 8) * kx - hx; fz = ((w ? w.py : it.py) + 8) * kz - hz; reach = 24; }        // (8 units in from the cut: not on the edge itself)
    else for (let i = 0; i < it.P.length; i += 2) reach = Math.max(reach, Math.hypot(it.P[i] - it.cx, it.P[i + 1] - it.cz));
    ends[bi] = o.ni; scores[bi] = it.score; spans[bi * 2] = v0; spans[bi * 2 + 1] = o.n - v0; at[bi * 3] = fx; at[bi * 3 + 1] = fz; at[bi * 3 + 2] = reach; kinds[bi] = it.kind;
  });
  const n = o.n, T = o.table();
  return { position: o.pos.slice(0, n * 3), normal: o.nor.slice(0, n * 3), bld: o.bld.slice(0, n * 3), style: T.data, styleW: T.width, styleH: T.height, index: o.idx.slice(0, o.ni), ends, scores, spans, at, kinds, lo: o.lo, hi: o.hi, count, all, bad, unit: UNIT };
}
