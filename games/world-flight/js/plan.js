// plan.js — working with building outlines: triangles for them, which way they lie, moving their walls in, cutting
// them at a line, and numbers drawn from a place on the Earth that come out the same on every computer and in every
// map tile. Runs in the map worker.
//
// An outline is a flat list [x, z, x, z, ...]. An outer one runs so that its inside is on the left of the way round
// with x to the right and z up the page (its area2 is positive); a courtyard's runs the other way.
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
  let stop = ear;
  while (ear.prev !== ear.next) {
    const prev = ear.prev, next = ear.next;
    if (isEar(ear)) { out.push(prev.i, ear.i, next.i); remove(ear); ear = next.next; stop = next.next; continue; }
    ear = next;
    if (ear !== stop) continue;
    // no clean ear left: first the corners that say nothing are taken out, then small crossings of two sides, then what
    // is left is cut in two along a line that crosses nothing
    if (!pass) { clip(filter(ear), out, 1); return; }
    if (pass === 1) { clip(uncross(filter(ear), out), out, 2); return; }
    halve(ear, out); return;
  }
}
const same = (a, b) => a.x === b.x && a.y === b.y;
const sgn = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const between = (p, q, r) => q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y);
function crosses(p1, q1, p2, q2) {
  const a = sgn(area(p1, q1, p2)), b = sgn(area(p1, q1, q2)), c = sgn(area(p2, q2, p1)), d = sgn(area(p2, q2, q1));
  return (a !== b && c !== d) || (a === 0 && between(p1, p2, q1)) || (b === 0 && between(p1, q2, q1)) || (c === 0 && between(p2, p1, q2)) || (d === 0 && between(p2, q1, q2));
}
function uncross(start, out) {
  if (!start) return start;
  let p = start;
  do {
    const a = p.prev, b = p.next.next;
    if (!same(a, b) && crosses(a, p, p.next, b) && locallyInside(a, b) && locallyInside(b, a)) { out.push(a.i, p.i, b.i); remove(p); remove(p.next); p = start = b; }
    p = p.next;
  } while (p !== start);
  return filter(p);
}
function halve(start, out) {
  let a = start;
  do {
    for (let b = a.next.next; b !== a.prev; b = b.next) if (a.i !== b.i && clear(a, b)) { let c = split(a, b); a = filter(a, a.next); c = filter(c, c.next); clip(a, out, 0); clip(c, out, 0); return; }
    a = a.next;
  } while (a !== start);
}
// may a line be drawn from one corner to another, inside and crossing nothing?
function clear(a, b) {
  if (a.next.i === b.i || a.prev.i === b.i) return false;
  let p = a; do { if (p.i !== a.i && p.next.i !== a.i && p.i !== b.i && p.next.i !== b.i && crosses(p, p.next, a, b)) return false; p = p.next; } while (p !== a);
  if (same(a, b)) return area(a.prev, a, a.next) > 0 && area(b.prev, b, b.next) > 0;
  if (!locallyInside(a, b) || !locallyInside(b, a) || !(area(a.prev, a, b.prev) || area(a, b.prev, b))) return false;
  let c = false; const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; p = a; do { if (p.y > y !== p.next.y > y && p.next.y !== p.y && x < ((p.next.x - p.x) * (y - p.y)) / (p.next.y - p.y) + p.x) c = !c; p = p.next; } while (p !== a);
  return c;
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
export const fract = (v) => v - Math.floor(v);
export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
export const lerp = (a, b, t) => a + (b - a) * t;
// a number from 0 to 1 that depends only on two whole numbers (the same on every computer and in every tile)
export const ih = (a, b) => { let h = (Math.imul(a | 0, 0x9E3779B1) ^ Math.imul(b | 0, 0x85EBCA6B)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297A2D39) >>> 0; h ^= h >>> 15; return (h >>> 0) / 4294967296; };
// the k-th draw for a building whose own number is `seed`
export const rnd = (seed, k) => ih(Math.floor(seed * 16777216), k * 7919 + 13);
// twice the signed area of a ring; outer rings come out positive (the tile's y runs downwards)
export function area2(r) { let a = 0; for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a; }
export function inside(r, x, y) {
  let c = false;
  for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) { const yi = r[i + 1], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) c = !c; }
  return c;
}
// what is left of a ring on one side of a line: the points with s * ( x*nx + y*ny - c ) >= 0
export function clipHalf(r, nx, ny, c, s) {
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
export const clipBox = (r, E) => clipHalf(clipHalf(clipHalf(clipHalf(r, 1, 0, 0, 1), 1, 0, E, -1), 0, 1, 0, 1), 0, 1, E, -1);

// The way a footprint lies: the direction most of its walls run in (walls at right angles count as the same
// direction), and how far it reaches along and across that. `keep`: take the direction as given.
export function axes(P, th, keep = false) {
  const ax = Math.cos(th), az = Math.sin(th); let s0 = 1e9, s1 = -1e9, d0 = 1e9, d1 = -1e9;
  for (let i = 0; i < P.length; i += 2) { const s = P[i] * ax + P[i + 1] * az, d = -P[i] * az + P[i + 1] * ax; if (s < s0) s0 = s; if (s > s1) s1 = s; if (d < d0) d0 = d; if (d > d1) d1 = d; }
  if (!keep && d1 - d0 > s1 - s0) return axes(P, th + Math.PI / 2, true);
  return { ax, az, bx: -az, bz: ax, s0, s1, d0, d1, L: Math.max(s1 - s0, 0.01), W: Math.max(d1 - d0, 0.01), mid: (d0 + d1) / 2, sm: (s0 + s1) / 2 };
}
export function frameOf(P) {
  let c = 0, s = 0;
  for (let i = 0, n = P.length, j = n - 2; i < n; j = i, i += 2) { const dx = P[i] - P[j], dz = P[i + 1] - P[j + 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; const a = Math.atan2(dz, dx) * 4; c += l * Math.cos(a); s += l * Math.sin(a); }
  return axes(P, Math.atan2(s, c) / 4);
}
// A ring moved inwards by d metres all round. Nothing (null) where the shape is too thin or too crooked for that.
export function inset(P, d) { const A = area2(P), Q = A > 0 ? shift(P, d) : null; return Q && area2(Q) > A * 0.04 ? Q : null; }
// (the same for any ring, to the left of the way it runs: for a yard's that is into the building, so the yard grows)
export function shift(P, d, any = false) {
  const n = P.length / 2, out = new Array(P.length); if (n < 3) return null;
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
  if (!any) for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((out[j * 2] - out[i * 2]) * (P[j * 2] - P[i * 2]) + (out[j * 2 + 1] - out[i * 2 + 1]) * (P[j * 2 + 1] - P[i * 2 + 1]) <= 0) return null; }
  return out;
}
// The ring with the corners left out that move its walls by less than `tol` metres (pilasters, shallow projections).
export function simpler(P, tol) {
  const id = []; for (let i = 0; i < P.length / 2; i++) id.push(i);
  for (;;) {
    const m = id.length; if (m <= 4) break; let best = tol, at = -1;
    for (let q = 0; q < m; q++) {
      const i = id[q] * 2, a = id[(q + m - 1) % m] * 2, b = id[(q + 1) % m] * 2, dx = P[b] - P[a], dz = P[b + 1] - P[a + 1], h = Math.abs((P[i] - P[a]) * dz - (P[i + 1] - P[a + 1]) * dx) / (Math.hypot(dx, dz) || 1); if (h < best) { best = h; at = q; }
    }
    if (at < 0) break; id.splice(at, 1);
  }
  return id.flatMap((i) => [P[i * 2], P[i * 2 + 1]]);
}
const crossing = (a, b) => {                    // do two rings cut each other
  for (let i = 0, h = a.length - 2; i < a.length; h = i, i += 2) {
    const ax = a[h], az = a[h + 1], ex = a[i] - ax, ez = a[i + 1] - az, x0 = Math.min(ax, a[i]), x1 = Math.max(ax, a[i]), z0 = Math.min(az, a[i + 1]), z1 = Math.max(az, a[i + 1]);
    for (let j = 0, g = b.length - 2; j < b.length; g = j, j += 2) {
      const cx = b[g], cz = b[g + 1], dx = b[j], dz = b[j + 1]; if (Math.max(cx, dx) < x0 || Math.min(cx, dx) > x1 || Math.max(cz, dz) < z0 || Math.min(cz, dz) > z1) continue;
      const p = ex * (cz - az) - ez * (cx - ax), q = ex * (dz - az) - ez * (dx - ax), fx = dx - cx, fz = dz - cz, u = fx * (az - cz) - fz * (ax - cx), v = fx * (a[i + 1] - cz) - fz * (a[i] - cx); if (p > 0 !== q > 0 && u > 0 !== v > 0) return true;
    }
  }
  return false;
};
// The steep attic of a building with its yards: where its slopes start (Q, and hq round the yards) and where they end
// (I, hi), `d` metres further in. `set`: it stands that far back from the walls, on a simpler outline, as the roofs of
// palaces do behind their balustrades. Null where there is no room for one.
// (on a crooked outline a wall shorter than the slope is deep would turn round: the corner beside it is given up)
function sloped(Q, d, spare) {
  for (let q = Q; ; ) {
    const I = shift(q, d); if (I) return [q, I]; if (spare-- <= 0 || q.length <= 8) return null;
    const n = q.length / 2, far = shift(q, d, true); let worst = 1, at = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = q[j * 2] - q[i * 2], dz = q[j * 2 + 1] - q[i * 2 + 1], k = ((far[j * 2] - far[i * 2]) * dx + (far[j * 2 + 1] - far[i * 2 + 1]) * dz) / (dx * dx + dz * dz || 1); if (k < worst) { worst = k; at = i; } }
    // of its two corners the one that moves the outline least
    const off = (i) => { const a = ((i + n - 1) % n) * 2, b = ((i + 1) % n) * 2, dx = q[b] - q[a], dz = q[b + 1] - q[a + 1]; return Math.abs((q[i * 2] - q[a]) * dz - (q[i * 2 + 1] - q[a + 1]) * dx) / (Math.hypot(dx, dz) || 1); }, j = (at + 1) % n, k = off(at) < off(j) ? at : j;
    q = q.slice(); q.splice(k * 2, 2);
  }
}
export function attic(P, Hs, d, set = 0) { if (!(d > 0)) return null;
  const yards = Hs.filter((h) => -area2(h) / 2 > (set ? 30 : 5));
  for (const [tol, back, k] of set ? [[set, set, 1], [set * 2, set * 2, 1], [set * 2, set * 3, 1], [set * 2.6, set * 4, 0.7]] : [[0, 0, 1], [0, 0, 0.6]]) {
    const foot = (r) => { if (!tol) return r; const q = simpler(r, tol); return sloped(q, back, 40)?.[1]; }, spare = tol ? 40 : 0, A = sloped(foot(P) || [], d * k, spare); if (!A || area2(A[1]) < area2(P) * 0.04) continue;
    const [Q, I] = A; if (tol && (crossing(Q, P) || !inside(P, Q[0], Q[1]))) continue;
    // (a yard too crooked for a slope round it has straight walls up to the top)
    const hq = [], hi = [], bad = (h) => !inside(I, h[0], h[1]) || crossing(h, I) || hi.some((g) => inside(g, h[0], h[1]) || crossing(h, g)); let ok = true;
    for (const y of yards) { const a = foot(y), b = a && sloped(a, d * k, spare); if (b && !bad(b[1]) && !(tol && crossing(b[0], y))) { hq.push(b[0]); hi.push(b[1]); } else if (!bad(y)) { hq.push(y); hi.push(y); } else if (!set || -area2(y) / 2 > 150) { ok = false; break; } }          // (over a small light well a palace's roof goes on)
    if (!ok) continue;
    return { Q, I, hq, hi, d: d * k };
  }
  return null;
}
export const circle = (cx, cz, r, n) => { const P = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; P.push(cx + Math.cos(t) * r, cz + Math.sin(t) * r); } return P; };
export const boxRing = (F, s, d, hs, hd) => { const P = []; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push((s + u * hs) * F.ax + (d + v * hd) * F.bx, (s + u * hs) * F.az + (d + v * hd) * F.bz); return P; };

// An outline without the points that say nothing: doubled ones, and ones on a straight wall (within `off` metres of
// it). The map is full of them (a neighbour's corner, a survey's extra points), and every one costs a wall.
export function tidy(P, off = 0.14) {
  const n = P.length / 2, keep = new Uint8Array(n).fill(1); let left = n;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n && left > 3; i++) {
    if (!keep[i]) continue;
    let h = (i + n - 1) % n, j = (i + 1) % n; while (!keep[h]) h = (h + n - 1) % n; while (!keep[j]) j = (j + 1) % n; if (h === j) break;
    const ax = P[h * 2], az = P[h * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1], x = P[i * 2], z = P[i * 2 + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    const e = l < 0.05 ? Math.hypot(x - ax, z - az) : Math.abs(dx * (z - az) - dz * (x - ax)) / l, t = l < 0.05 ? 0.5 : ((x - ax) * dx + (z - az) * dz) / (l * l);
    if (Math.hypot(x - ax, z - az) < 0.25 || (e < off && t > -0.05 && t < 1.05)) { keep[i] = 0; left--; }
  }
  if (left === n) return P;
  const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(P[i * 2], P[i * 2 + 1]);
  return out;
}
// a slow swell from 0 to 1 over the ground (`size` in map units, 4096 to a square): what neighbours have in common
export function swell(gx, gy, size, salt) {
  const x = gx / size, y = gy / size, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => ih(p * 7 + salt * 131, q * 13 + salt);
  return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b);
}
