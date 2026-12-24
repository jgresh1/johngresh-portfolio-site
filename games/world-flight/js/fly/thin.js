// thin.js — fewer triangles for a small screen, worked out on the visitor's own device.
//
// From where a phone shows it, a dot of the screen is one to four centimetres of an aircraft, and the light models
// have parts far finer than that. Here corners are drawn together, the least missed first, for as long as the
// surface stays within a given distance of where it was. No corner is moved or added: what comes out is a shorter list
// of triangles for the same corners, so paint, shade and light on them stay exactly right.
//
// Things that touch are thinned together, whatever they are painted with, or a crack would open between them. Where two
// finishes, two colours or a hard edge meet, corners go along that line and never across it.
//
// Pure arithmetic, no page needed: it runs in a worker (thin.worker.js) and in Node (tools/test-thin.mjs).

const MISS = 24, TURN = 1, CALM = 40;         // of 255: how far colour or shade may be off anywhere; and what of that a turn of the surface counts (in 127ths);
// and a triangle whose corners differ less than CALM may grow as it likes
const mixHash = (h, v) => { h = Math.imul(h ^ v, 0x9E3779B1); return h ^ (h >>> 15); };

// the same corner stored more than once becomes one: `same(i, j)` says whether two are alike, `hash(i)` finds likely ones
function unique(n, hash, same) {
  let size = 1024; while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), out = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let h = hash(i) & (size - 1);
    for (;;) { const j = table[h]; if (j < 0) { table[h] = i; out[i] = i; break; } if (same(i, j)) { out[i] = j; break; } h = (h + 1) & (size - 1); }
  }
  return out;
}

// pos: xyz of every corner. tri: three corners for each triangle. mesh: which of the meshes each triangle is of.
// attrs: everything else a corner carries: [{ words: Uint8Array, stride }] (bytes), compared exactly. soft: up to twelve
// bytes a corner of colour and stored shade, which should not change much along a corner that goes.
// most: metres a mesh may be off at any time (glass: a pane's mirror image shows what its shape alone does not).
// print: two numbers a corner, where on its picture it is, in metres of surface: a picture may slip no farther than the shape.
// facing: three signed bytes a corner, which way the surface faces there; light falls by that.
// errs: metres, rising. Gives back for each of them { tri, mesh }.
export function thin({ pos, tri, mesh, vmesh, attrs = [], soft = null, most = null, facing = null, print = null, errs }) {
  const nv = pos.length / 3, Q = 40000;                     // (corners closer than a fortieth of a millimetre are one place)
  const at = unique(nv, (i) => mixHash(mixHash(mixHash(0, Math.round(pos[i * 3] * Q)), Math.round(pos[i * 3 + 1] * Q)), Math.round(pos[i * 3 + 2] * Q)),
    (i, j) => Math.round(pos[i * 3] * Q) === Math.round(pos[j * 3] * Q) && Math.round(pos[i * 3 + 1] * Q) === Math.round(pos[j * 3 + 1] * Q) && Math.round(pos[i * 3 + 2] * Q) === Math.round(pos[j * 3 + 2] * Q));
  const one = unique(nv, (i) => { let h = mixHash(at[i], vmesh[i]); for (const a of attrs) for (let k = a.stride * i, e = k + a.stride; k < e; k++) h = Math.imul(h ^ a.words[k], 0x01000193); return h ^ (h >>> 13); },
    (i, j) => { if (at[i] !== at[j] || vmesh[i] !== vmesh[j]) return false; for (const a of attrs) for (let p = a.stride * i, q = a.stride * j, e = p + a.stride; p < e; p++, q++) if (a.words[p] !== a.words[q]) return false; return true; });
  let T = new Uint32Array(tri.length), M = new Uint32Array(tri.length / 3), n = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const a = one[tri[t]], b = one[tri[t + 1]], c = one[tri[t + 2]]; if (at[a] === at[b] || at[b] === at[c] || at[a] === at[c]) continue;
    T[n * 3] = a; T[n * 3 + 1] = b; T[n * 3 + 2] = c; M[n++] = mesh[t / 3];
  }
  const P = new Uint32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = at[T[i]];         // (the place each corner of T is at: read far more often than anything else)
  // pieces that hang together, and how large each is: one smaller than can be seen goes whole
  const up = new Int32Array(nv); for (let i = 0; i < nv; i++) up[i] = i;
  const root = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let t = 0; t < n; t++) { const a = root(P[t * 3]); let b = root(P[t * 3 + 1]); if (a !== b) up[b] = a; b = root(P[t * 3 + 2]); if (root(a) !== b) up[b] = root(a); }
  const box = new Float32Array(nv * 6), big = new Float32Array(nv); for (let i = 0; i < nv; i++) { box[i * 6] = box[i * 6 + 1] = box[i * 6 + 2] = 1e9; box[i * 6 + 3] = box[i * 6 + 4] = box[i * 6 + 5] = -1e9; }
  for (let i = 0; i < n * 3; i++) { const v = T[i], r = root(at[v]) * 6; for (let k = 0; k < 3; k++) { const x = pos[v * 3 + k]; if (x < box[r + k]) box[r + k] = x; if (x > box[r + 3 + k]) box[r + 3 + k] = x; } }
  for (let i = 0; i < nv; i++) if (box[i * 6 + 3] > -1e9) big[i] = Math.hypot(box[i * 6 + 3] - box[i * 6], box[i * 6 + 4] - box[i * 6 + 1], box[i * 6 + 5] - box[i * 6 + 2]);

  // how far a place is from the surfaces that meet at a corner (Garland and Heckbert's quadrics), by area
  const q = new Float64Array(nv * 11);
  const plane = (v, a, b, c, d, w) => { v *= 11; q[v] += w * a * a; q[v + 1] += w * a * b; q[v + 2] += w * a * c; q[v + 3] += w * a * d; q[v + 4] += w * b * b; q[v + 5] += w * b * c; q[v + 6] += w * b * d; q[v + 7] += w * c * c; q[v + 8] += w * c * d; q[v + 9] += w * d * d; q[v + 10] += w; };
  const miss = (v, p) => { const x = pos[p * 3], y = pos[p * 3 + 1], z = pos[p * 3 + 2]; v *= 11; const e = q[v] * x * x + q[v + 4] * y * y + q[v + 7] * z * z + 2 * (q[v + 1] * x * y + q[v + 2] * x * z + q[v + 5] * y * z + q[v + 3] * x + q[v + 6] * y + q[v + 8] * z) + q[v + 9]; return Math.abs(e) / Math.max(q[v + 10], 1e-12); };

  const strict = new Float32Array(nv).fill(1e9); if (most) for (let i = 0; i < nv; i++) { const c = most[vmesh[i]] ** 2; if (c < strict[at[i]]) strict[at[i]] = c; }
  const head = new Uint32Array(nv + 1), stamp = new Int32Array(nv).fill(-1), count = new Int32Array(nv), rim = new Uint8Array(nv), knot = new Uint8Array(nv), held = new Uint8Array(nv);
  let list = new Uint32Array(n * 3), eA = new Uint32Array(n * 3 + 3), eB = new Uint32Array(n * 3 + 3), eN = new Uint8Array(n * 3 + 3), cost = new Float32Array(n * 3 + 3), order = new Uint32Array(n * 3 + 3), order2 = new Uint32Array(n * 3 + 3);
  const bits = new Uint32Array(cost.buffer), ring = new Uint32Array(4096), mapA = new Uint32Array(64), mapB = new Uint32Array(64);
  const around = () => {
    head.fill(0); for (let i = 0; i < n * 3; i++) head[P[i] + 1]++;
    for (let i = 0; i < nv; i++) head[i + 1] += head[i];
    const next = count; for (let i = 0; i < nv; i++) next[i] = head[i];
    for (let i = 0; i < n * 3; i++) list[next[P[i]]++] = (i / 3) | 0;
  };
  // every edge once, with how many triangles share it
  let ne = 0;
  const edges = () => {
    ne = 0; rim.fill(0); knot.fill(0); stamp.fill(-1);
    for (let a = 0; a < nv; a++) {
      let r = 0;
      for (let k = head[a], end = head[a + 1]; k < end; k++) {
        const t = list[k] * 3;
        for (let j = t; j < t + 3; j++) { const b = P[j]; if (b <= a) continue; if (stamp[b] !== a) { stamp[b] = a; count[b] = 1; if (r < 4096) ring[r++] = b; } else count[b]++; }
      }
      for (let j = 0; j < r; j++) { const b = ring[j], c = count[b]; if (c === 1) rim[a] = rim[b] = 1; else if (c > 2) knot[a] = knot[b] = 1; eA[ne] = a; eB[ne] = b; eN[ne++] = c > 255 ? 255 : c; }
    }
  };
  around(); edges();
  const nrm = [0, 0, 0], face = (a, b, c) => { const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2], ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az, vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az; nrm[0] = uy * vz - uz * vy; nrm[1] = uz * vx - ux * vz; nrm[2] = ux * vy - uy * vx; return Math.sqrt(nrm[0] * nrm[0] + nrm[1] * nrm[1] + nrm[2] * nrm[2]); };
  for (let t = 0; t < n; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2], l = face(a, b, c); if (l < 1e-14) continue; const x = nrm[0] / l, y = nrm[1] / l, z = nrm[2] / l, d = -(x * pos[a * 3] + y * pos[a * 3 + 1] + z * pos[a * 3 + 2]);
    plane(at[a], x, y, z, d, l); plane(at[b], x, y, z, d, l); plane(at[c], x, y, z, d, l);
    // an open edge is held by a wall standing on it, and so is a line where two finishes meet (else it would wander)
    for (let j = 0; j < 3; j++) {
      const u = T[t * 3 + j], v = T[t * 3 + (j + 1) % 3], pu = at[u], pv = at[v]; let k = 0, seam = false; if (!(rim[pu] && rim[pv])) { k = 2; }
      if (!k) for (let m = head[pu]; m < head[pu + 1]; m++) { const s = list[m] * 3; if (at[T[s]] === pv || at[T[s + 1]] === pv || at[T[s + 2]] === pv) k++; }
      else for (let m = head[pu]; m < head[pu + 1] && !seam; m++) { const s = list[m]; if (s !== t && (at[T[s * 3]] === pv || at[T[s * 3 + 1]] === pv || at[T[s * 3 + 2]] === pv)) { const hasU = T[s * 3] === u || T[s * 3 + 1] === u || T[s * 3 + 2] === u, hasV = T[s * 3] === v || T[s * 3 + 1] === v || T[s * 3 + 2] === v; seam = !(hasU && hasV); } }
      if (k !== 1 && !seam) continue;
      const ex = pos[v * 3] - pos[u * 3], ey = pos[v * 3 + 1] - pos[u * 3 + 1], ez = pos[v * 3 + 2] - pos[u * 3 + 2], el = Math.hypot(ex, ey, ez); if (el < 1e-9) continue;
      const wx = (ey * z - ez * y) / el, wy = (ez * x - ex * z) / el, wz = (ex * y - ey * x) / el, wd = -(wx * pos[u * 3] + wy * pos[u * 3 + 1] + wz * pos[u * 3 + 2]), w = el * el * (k === 1 ? 6 : 1.5); plane(pu, wx, wy, wz, wd, w); plane(pv, wx, wy, wz, wd, w);
    }
  }

  let short = 0, room = 0, least = 0;
  // Can corner a go to where b is? Every finish at a must also be at b, joined to it by a triangle that has both; and no
  // triangle may turn over. For each finish it also finds which of the triangles that are left now lies where a was.
  let maps = 0; const fit = new Float64Array(64), overU = new Uint32Array(64), overV = new Uint32Array(64), partU = new Float64Array(64), partV = new Float64Array(64);
  // A triangle that runs from light to dark, or round an edge, shows that over all its width: how much such triangles have
  // grown, by how much they differ from corner to corner, is counted together and handed on (`spilt`).
  const spilt = new Float32Array(nv); let spill = 0;
  const contrast = (i, j) => { let most = 0; if (soft) for (let p = i * 12, e = p + 12, r = j * 12; p < e; p++, r++) { const d = Math.abs(soft[p] - soft[r]); if (d > most) most = d; } if (facing) { const x = facing[i * 3] - facing[j * 3], y = facing[i * 3 + 1] - facing[j * 3 + 1], z = facing[i * 3 + 2] - facing[j * 3 + 2], d = Math.sqrt(x * x + y * y + z * z); if (d > most) most = d; } return most; };
  const may = (a, b) => {
    maps = 0; spill = spilt[a]; const bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2], ax = pos[a * 3] - bx, ay = pos[a * 3 + 1] - by, az = pos[a * 3 + 2] - bz;
    for (let k = head[a]; k < head[a + 1]; k++) {
      const t = list[k] * 3, pi = P[t], pj = P[t + 1], pl = P[t + 2]; if (pi !== b && pj !== b && pl !== b || pi === pj || pj === pl || pi === pl) continue; const i = T[t], j = T[t + 1], l = T[t + 2];
      const wb = pi === b ? i : pj === b ? j : l;
      const wa = pi === a ? i : pj === a ? j : l; let m = 0; for (; m < maps; m++) if (mapA[m] === wa) break; if (m < maps) { if (mapB[m] !== wb) return false; } else { if (maps === 64) return false; fit[maps] = -1e9; mapA[maps] = wa; mapB[maps++] = wb; }
    }
    for (let k = head[a]; k < head[a + 1]; k++) {
      const t = list[k] * 3, pi = P[t], pj = P[t + 1], pl = P[t + 2]; if (pi === pj || pj === pl || pi === pl || pi === b || pj === b || pl === b) continue; const i = T[t], j = T[t + 1], l = T[t + 2];
      const s = pi === a ? 0 : pj === a ? 1 : 2, wa = s === 0 ? i : s === 1 ? j : l; let m = 0; for (; m < maps; m++) if (mapA[m] === wa) break; if (m === maps) return false;
      const u = s === 0 ? j : s === 1 ? l : i, v = s === 0 ? l : s === 1 ? i : j, l0 = face(a, u, v), x = nrm[0], y = nrm[1], z = nrm[2], l1 = face(b, u, v);
      if (x * nrm[0] + y * nrm[1] + z * nrm[2] < 0.3 * l0 * l1) return false;
      if (l1 > l0) { const w = mapB[m], c = Math.max(contrast(w, u), contrast(w, v), contrast(u, v)) - CALM; if (c > 0) { spill += c * (l1 - l0) * 0.5; if (spill > room) return false; } }
      const ux = pos[u * 3] - bx, uy = pos[u * 3 + 1] - by, uz = pos[u * 3 + 2] - bz, vx = pos[v * 3] - bx, vy = pos[v * 3 + 1] - by, vz = pos[v * 3 + 2] - bz;
      const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, au = ax * ux + ay * uy + az * uz, av = ax * vx + ay * vy + az * vz, d = uu * vv - uv * uv; if (d < 1e-24) continue;
      const p = (vv * au - uv * av) / d, r = (uu * av - uv * au) / d, in_ = Math.min(p, r, 1 - p - r); if (in_ > fit[m]) { fit[m] = in_; overU[m] = u; overV[m] = v; partU[m] = p; partV[m] = r; }
    }
    return true;
  };
  // Where a was, the picture now shows what lies between b and two of its neighbours. Colour, stored shade and the way
  // the surface faces there may not be far from what a had. (Measured only against b, the strip in which a wing tip
  // turns from "up" to "outward" grew three times as wide, and the tip came out dark.) What is only a dot or two wide
  // counts for less, and what a corner has missed already counts on.
  let sum = 0, slip = 0; const owed = new Float32Array(nv), slid = print ? new Float32Array(nv) : null;
  const bleeds = (a, b) => {
    const x = pos[a * 3] - pos[b * 3], y = pos[a * 3 + 1] - pos[b * 3 + 1], z = pos[a * 3 + 2] - pos[b * 3 + 2], l = x * x + y * y + z * z, much = l < short ? Math.sqrt(l / short) : 1; sum = owed[a]; slip = print ? slid[a] : 0;
    for (let m = 0; m < maps; m++) {
      const wa = mapA[m], wb = mapB[m], u = overU[m], v = overV[m]; let p = 0, r = 0, o = 1, most = 0;
      if (fit[m] > -1e8) { p = partU[m] < 0 ? 0 : partU[m]; r = partV[m] < 0 ? 0 : partV[m]; o = 1 - partU[m] - partV[m]; if (o < 0) o = 0; const all = p + r + o; p /= all; r /= all; o /= all; }
      if (soft) for (let k = 0; k < 12; k++) { const d = Math.abs(soft[wa * 12 + k] - o * soft[wb * 12 + k] - p * soft[u * 12 + k] - r * soft[v * 12 + k]); if (d > most) most = d; }
      if (facing) {                                         // (the card makes it one long again, so only its direction counts)
        const A = wa * 3, B = wb * 3, U = u * 3, V = v * 3, nx = o * facing[B] + p * facing[U] + r * facing[V], ny = o * facing[B + 1] + p * facing[U + 1] + r * facing[V + 1], nz = o * facing[B + 2] + p * facing[U + 2] + r * facing[V + 2], q = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), q0 = 127 / (Math.sqrt(facing[A] ** 2 + facing[A + 1] ** 2 + facing[A + 2] ** 2) || 1);
        const dx = facing[A] * q0 - nx * q, dy = facing[A + 1] * q0 - ny * q, dz = facing[A + 2] * q0 - nz * q, d = Math.sqrt(dx * dx + dy * dy + dz * dz) * TURN; if (d > most) most = d;
      }
      const e = owed[a] + most * much; if (e > MISS) return true; if (e > sum) sum = e;
      if (print) { const d = slid[a] + Math.hypot(print[wa * 2] - o * print[wb * 2] - p * print[u * 2] - r * print[v * 2], print[wa * 2 + 1] - o * print[wb * 2 + 1] - p * print[u * 2 + 1] - r * print[v * 2 + 1]); if (d > least) return true; if (d > slip) slip = d; }
    }
    return false;
  };

  const out = [];
  for (const err of errs) {
    const lim = err * err; short = lim * 36; room = MISS * short; least = err;
    { let k = 0; for (let t = 0; t < n; t++) if (big[root(P[t * 3])] >= err * 2.2) { for (let j = 0; j < 3; j++) { T[k * 3 + j] = T[t * 3 + j]; P[k * 3 + j] = P[t * 3 + j]; } M[k++] = M[t]; } n = k; }
    for (let pass = 0; pass < 24 && n; pass++) {
      around(); edges();
      let c = 0;
      for (let e = 0; e < ne; e++) {
        const a = eA[e], b = eB[e], k = eN[e]; let best = Infinity, flip = false;
        if ((!rim[a] || k === 1) && (!knot[a] || k > 2)) { const f = miss(a, b); if (f <= strict[a]) best = f; }
        if ((!rim[b] || k === 1) && (!knot[b] || k > 2)) { const f = miss(b, a); if (f < best && f <= strict[b]) { best = f; flip = true; } }
        if (best <= lim) { if (flip) { eA[e] = b; eB[e] = a; } cost[e] = best; order[c++] = e; }
      }
      if (!c) break;
      // cheapest first (sorted by the bits of the number, upper half after lower)
      for (const sh of [8, 20]) { const cnt = new Uint32Array(4097); for (let i = 0; i < c; i++) cnt[((bits[order[i]] >>> sh) & 4095) + 1]++; for (let i = 0; i < 4096; i++) cnt[i + 1] += cnt[i]; for (let i = 0; i < c; i++) order2[cnt[(bits[order[i]] >>> sh) & 4095]++] = order[i]; [order, order2] = [order2, order]; }
      held.fill(0); let went = 0;
      for (let i = 0; i < c; i++) {
        const e = order[i], a = eA[e], b = eB[e]; if (held[a] || held[b] === 2 || !may(a, b) || bleeds(a, b)) continue;
        for (let k = head[a]; k < head[a + 1]; k++) { const t = list[k] * 3; for (let j = t; j < t + 3; j++) { if (P[j] !== a) continue; const w = T[j]; for (let m = 0; m < maps; m++) if (mapA[m] === w) { T[j] = mapB[m]; P[j] = b; break; } } }
        for (let k = 0, x = a * 11, y = b * 11; k < 11; k++) q[y + k] += q[x + k];
        if (print && slip > slid[b]) slid[b] = slip;
        if (sum > owed[b]) owed[b] = sum; if (spill > spilt[b]) spilt[b] = spill;
        held[a] = 2; held[b] = 1; went++;                    // (a is gone; b has triangles its own list does not know of yet, so it stays put for this round)
      }
      let k = 0; for (let t = 0; t < n; t++) { const a = P[t * 3], b = P[t * 3 + 1], d = P[t * 3 + 2]; if (a === b || b === d || a === d) continue; if (k !== t) { P[k * 3] = a; P[k * 3 + 1] = b; P[k * 3 + 2] = d; T[k * 3] = T[t * 3]; T[k * 3 + 1] = T[t * 3 + 1]; T[k * 3 + 2] = T[t * 3 + 2]; M[k] = M[t]; } k++; }
      const gone = n - k; n = k; if (went < 24 || gone < n * 0.012) break;
    }
    out.push({ tri: T.slice(0, n * 3), mesh: M.slice(0, n) });
  }
  return out;
}

// Put the triangles of a list in the order of which box of space they are in (cubes `cell` wide). Gives back, for each box
// that has any, eight numbers: where its stretch starts, how many corners it has, and its true size.
function sortByPlace(index, pos, base, cell) {
  const n = index.length / 3; if (!n) return new Float32Array(0); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], mid = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const m = (pos[(index[t * 3] - base) * 3 + k] + pos[(index[t * 3 + 1] - base) * 3 + k] + pos[(index[t * 3 + 2] - base) * 3 + k]) / 3; mid[t * 3 + k] = m; if (m < lo[k]) lo[k] = m; if (m > hi[k]) hi[k] = m; }
  const N = lo.map((x, k) => Math.min(Math.max(1, Math.round((hi[k] - x) / cell)), 32)), all = N[0] * N[1] * N[2], of = new Uint16Array(n), start = new Uint32Array(all + 1);
  // (the lowest middle, once stored, may be a hair below `lo`: without the 0 its triangle was lost)
  for (let t = 0; t < n; t++) { let c = 0; for (let k = 0; k < 3; k++) c = c * N[k] + Math.max(0, Math.min(N[k] - 1, Math.floor((mid[t * 3 + k] - lo[k]) / Math.max(hi[k] - lo[k], 1e-9) * N[k]))); of[t] = c; start[c + 1]++; }
  for (let c = 0; c < all; c++) start[c + 1] += start[c];
  const was = index.slice(), at = start.slice(), out = []; for (let t = 0; t < n; t++) { const to = at[of[t]]++; for (let k = 0; k < 3; k++) index[to * 3 + k] = was[t * 3 + k]; }
  for (let c = 0; c < all; c++) {
    if (start[c + 1] === start[c]) continue; const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = start[c] * 3; i < start[c + 1] * 3; i++) for (let k = 0, v = (index[i] - base) * 3; k < 3; k++) { const x = pos[v + k]; if (x < b[k]) b[k] = x; if (x > b[k + 3]) b[k + 3] = x; }
    out.push(start[c] * 3, (start[c + 1] - start[c]) * 3, ...b);
  }
  return new Float32Array(out);
}

// The same for meshes as a page holds them. parts: [{ pos, index (or null), attrs: [{ array, size, normal? }], base, flip, most }], all
// in one frame of reference. Gives back lists[level][part]: corner numbers with `base` added, turned over where `flip`; level 0 is
// the whole part. And places[level][part]: the stretches of that list by place (sortByPlace).
export function lighter({ parts, errs, cell }) {
  const whole = parts.map((p) => { const n = p.index ? p.index.length : p.pos.length / 3, O = new Uint32Array(n - n % 3); for (let i = 0; i < O.length; i++) O[i] = (p.index ? p.index[i] : i) + p.base; if (p.flip) for (let i = 0; i < O.length; i += 3) { const a = O[i]; O[i] = O[i + 1]; O[i + 1] = a; } return O; });
  const lists = [whole, ...thinParts({ parts, errs })]; return { lists, places: lists.map((l) => l.map((a, i) => sortByPlace(a, parts[i].pos, parts[i].base, cell))) };
}
export function thinParts({ parts, errs }) {
  let nv = 0, nt = 0, stride = 0;
  for (const p of parts) { p.n = p.pos.length / 3; p.t = ((p.index ? p.index.length : p.n) / 3) | 0; nv += p.n; nt += p.t; stride = Math.max(stride, p.attrs.reduce((s, a) => s + a.size * a.array.BYTES_PER_ELEMENT, 0)); }
  const pos = new Float32Array(nv * 3), tri = new Uint32Array(nt * 3), mesh = new Uint32Array(nt), vmesh = new Uint32Array(nv), words = new Uint8Array(nv * stride), soft = new Uint8Array(nv * 12), facing = new Int8Array(nv * 3), print = parts.some((p) => p.attrs.some((a) => a.print)) ? new Float32Array(nv * 2) : null;
  let v = 0, t = 0;
  parts.forEach((p, i) => {
    pos.set(p.pos, v * 3); vmesh.fill(i, v, v + p.n); mesh.fill(i, t, t + p.t); let o = 0, c = 0;
    for (const { array, size, normal, print: on } of p.attrs) {
      if (on) {                                            // (how many metres of this part one whole picture covers, by area)
        const I = (t, j) => (p.index ? p.index[t * 3 + j] : t * 3 + j); let A = 0, U = 0;
        for (let n = 0; n < p.t; n++) { const a = I(n, 0), b = I(n, 1), c = I(n, 2), q = p.pos, e = [0, 1, 2].map((k) => q[b * 3 + k] - q[a * 3 + k]), f = [0, 1, 2].map((k) => q[c * 3 + k] - q[a * 3 + k]); A += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]); U += Math.abs((array[b * size] - array[a * size]) * (array[c * size + 1] - array[a * size + 1]) - (array[c * size] - array[a * size]) * (array[b * size + 1] - array[a * size + 1])); }
        const m = U > 0 ? Math.sqrt(A / U) : 0; for (let n = 0; n < p.n; n++) { print[(v + n) * 2] = array[n * size] * m; print[(v + n) * 2 + 1] = array[n * size + 1] * m; }
      }
      if (normal) { const k = array instanceof Int8Array ? 1 : array instanceof Int16Array ? 127 / 32767 : 127; for (let n = 0; n < p.n; n++) for (let j = 0; j < 3; j++) facing[(v + n) * 3 + j] = Math.round(array[n * size + j] * k); }
      const b = size * array.BYTES_PER_ELEMENT, B = new Uint8Array(array.buffer, array.byteOffset, p.n * b);
      for (let n = 0; n < p.n; n++) for (let j = 0, w = (v + n) * stride + o, r = n * b; j < b; j++) words[w + j] = B[r + j];
      if (array instanceof Uint8Array) for (let j = 0; j < size && c < 12; j++, c++) for (let n = 0; n < p.n; n++) soft[(v + n) * 12 + c] = B[n * b + j];
      o += b;
    }
    for (let n = 0, e = p.t * 3; n < e; n++) tri[t * 3 + n] = (p.index ? p.index[n] : n) + v;
    p.v0 = v; v += p.n; t += p.t;
  });
  return thin({ pos, tri, mesh, vmesh, attrs: [{ words, stride }], soft, most: parts.map((p) => p.most || 1), facing, print, errs }).map((l) => {
    const count = new Uint32Array(parts.length), at = new Uint32Array(parts.length); for (const i of l.mesh) count[i] += 3;
    const out = parts.map((p, i) => new Uint32Array(count[i]));
    for (let n = 0; n < l.mesh.length; n++) { const i = l.mesh[n], p = parts[i], d = p.base - p.v0, O = out[i], f = at[i], a = l.tri[n * 3] + d, b = l.tri[n * 3 + 1] + d; O[f] = p.flip ? b : a; O[f + 1] = p.flip ? a : b; O[f + 2] = l.tri[n * 3 + 2] + d; at[i] += 3; }
    return out;
  });
}

// A room that stands still. parts: [{ pos, normal, index, coat (eight bytes, onepaint.js), group, cast }]. They come
// back as one set of corners for all of them, thinned, and for each group the triangles sorted by which box of the room
// they are in, so that what is behind the camera need not be drawn; and for each value of `cast` the list that shades.
export function thinRoom({ parts, groups, casts, err, cell }) {
  const [lists] = thinParts({ errs: [err], parts: parts.map((p) => ({ pos: p.pos, index: p.index, attrs: [{ array: p.normal, size: 3, normal: true }], base: 0, flip: false })) });
  const use = parts.map((p) => new Int32Array(p.pos.length / 3).fill(-1)); let nv = 0; lists.forEach((L, i) => { const u = use[i]; for (const v of L) if (u[v] < 0) u[v] = nv++; });
  const pos = new Float32Array(nv * 3), normal = new Int8Array(nv * 4), paint = new Uint8Array(nv * 4), coat = new Uint8Array(nv * 4), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  parts.forEach((p, i) => { use[i].forEach((to, v) => {
    if (to < 0) return;
    for (let k = 0; k < 3; k++) { const x = pos[to * 3 + k] = p.pos[v * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; normal[to * 4 + k] = Math.round(127 * p.normal[v * 3 + k]); paint[to * 4 + k] = p.coat[k]; }
    coat[to * 4] = p.coat[4]; coat[to * 4 + 1] = p.coat[5];
  }); });
  const N = lo.map((x, k) => Math.max(1, Math.ceil((hi[k] - x) / cell[k]))), cells = N[0] * N[1] * N[2], out = [];
  const shade = Array.from({ length: casts }, (_, c) => { let n = 0; parts.forEach((p, i) => { if (p.cast === c) n += lists[i].length; }); const a = new Uint32Array(n); n = 0; parts.forEach((p, i) => { if (p.cast === c) for (const v of lists[i]) a[n++] = use[i][v]; }); return a; });
  for (let g = 0; g < groups; g++) {
    const mine = parts.map((p, i) => i).filter((i) => parts[i].group === g), count = new Uint32Array(cells + 1), box = new Float32Array(cells * 6).fill(1e9); let n = 0; for (const i of mine) n += lists[i].length / 3;
    const tri = new Uint32Array(n * 3), of = new Uint16Array(n); let t = 0;
    for (const i of mine) for (let j = 0, L = lists[i]; j < L.length; j += 3, t++) {
      let c = 0; for (let k = 0; k < 3; k++) tri[t * 3 + k] = use[i][L[j + k]];
      for (let k = 0; k < 3; k++) { const m = (pos[tri[t * 3] * 3 + k] + pos[tri[t * 3 + 1] * 3 + k] + pos[tri[t * 3 + 2] * 3 + k]) / 3; c = c * N[k] + Math.max(0, Math.min(N[k] - 1, Math.floor((m - lo[k]) / cell[k]))); }
      of[t] = c; count[c + 1]++; for (let k = 0; k < 9; k++) { const x = pos[tri[t * 3 + (k / 3 | 0)] * 3 + k % 3], a = c * 6 + k % 3; if (x < box[a]) box[a] = x; if (box[a + 3] === 1e9 || x > box[a + 3]) box[a + 3] = x; }
    }
    for (let c = 0; c < cells; c++) count[c + 1] += count[c];
    const at = count.slice(), index = new Uint32Array(n * 3); for (t = 0; t < n; t++) { const to = at[of[t]]++; index[to * 3] = tri[t * 3]; index[to * 3 + 1] = tri[t * 3 + 1]; index[to * 3 + 2] = tri[t * 3 + 2]; }
    const full = []; for (let c = 0; c < cells; c++) if (count[c + 1] > count[c]) full.push({ start: count[c] * 3, end: count[c + 1] * 3, box: Array.from(box.subarray(c * 6, c * 6 + 6)) });
    out.push({ index, cells: full });
  }
  return { pos, normal, paint, coat, groups: out, shade };
}
