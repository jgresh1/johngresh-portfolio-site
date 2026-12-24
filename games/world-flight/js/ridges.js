// ridges.js — a pitched roof over any outline: an L, a T, a U, a crooked farmhouse.
//
// Every wall's roof slope climbs inwards at the same pitch, so the ridges, hips and valleys lie where two slopes are
// equally high: the outline's "straight skeleton". It is found by letting the outline shrink and noting where
// corners run together (a hip ends) or a corner that points inwards runs into the wall opposite (the roof divides).
// Each wall then owns one sloping face. An end wall between two long ones can be made a gable: its face is stood up
// and the ridge carried out over it.
//
// Lengths in metres. Outlines run so that the inside is on the left of the way round (x right, z up the page), the
// way shapes.js keeps them.

const cross = (ax, az, bx, bz) => ax * bz - az * bx;

// how a corner between two walls (inward normals a and b) moves as both walls step in by one metre
function pace(ax, az, bx, bz) {
  const det = cross(ax, az, bx, bz);
  if (Math.abs(det) < 1e-4) return ax * bx + az * bz > 0 ? [ax, az] : null;                 // one straight wall; or two facing walls meeting (a ridge)
  return [(bz - az) / det, (ax - bx) / det];
}

// the outline with every wall moved outwards by its own distance (eaves); null where that folds it over itself
export function outset(P, by) {
  const n = P.length / 2, N = [], out = new Array(P.length);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = P[j * 2] - P[i * 2], dz = P[j * 2 + 1] - P[i * 2 + 1], l = Math.hypot(dx, dz) || 1; N.push(-dz / l, dx / l); }
  for (let i = 0; i < n; i++) {
    const h = (i + n - 1) % n, ax = N[h * 2], az = N[h * 2 + 1], bx = N[i * 2], bz = N[i * 2 + 1], det = cross(ax, az, bx, bz), oa = -by[h], ob = -by[i];
    let vx, vz; if (Math.abs(det) < 0.05) { vx = (ax * oa + bx * ob) / 2; vz = (az * oa + bz * ob) / 2; } else { vx = (oa * bz - ob * az) / det; vz = (ob * ax - oa * bx) / det; }
    const l = Math.hypot(vx, vz), m = 2.2 * Math.max(Math.abs(oa), Math.abs(ob)); if (l > m && l > 0) { vx *= m / l; vz *= m / l; }          // (a sharp corner's eaves do not run out to a point)
    out[i * 2] = P[i * 2] + vx; out[i * 2 + 1] = P[i * 2 + 1] + vz;
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((out[j * 2] - out[i * 2]) * (P[j * 2] - P[i * 2]) + (out[j * 2 + 1] - out[i * 2 + 1]) * (P[j * 2 + 1] - P[i * 2 + 1]) <= 0) return null; }
  return out;
}

// P: the outline. gable(i): should wall i, if its face is a plain triangle, be a gable end?
// Returns { faces: [[x, z, rise, ...], ...] one for each wall (its foot first), gables: { i: [x, z, rise] }, top } with
// rise in metres of run (times the pitch it is a height), or null where the outline is too odd.
export function ridges(P, gable = null) {
  const n = P.length / 2; if (n < 3 || n > 40) return null;
  // each wall: its inward normal and how far along it the wall lies (a few millimetres off, differently for each, so
  // that in a regular outline things happen one after another and not all at the same moment)
  const E = [];
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, dx = P[j * 2] - P[i * 2], dz = P[j * 2 + 1] - P[i * 2 + 1], l = Math.hypot(dx, dz); if (l < 1e-3) return null;
    const nx = -dz / l, nz = dx / l; E.push({ nx, nz, c: nx * P[i * 2] + nz * P[i * 2 + 1] + ((i * 0.618034) % 1) * 0.004, dx: dx / l, dz: dz / l, nodes: [] }); area += cross(P[i * 2], P[i * 2 + 1], P[j * 2], P[j * 2 + 1]) / 2;
  }
  if (area <= 0) return null;
  const nodes = [];
  const node = (x, z, t) => { for (const q of nodes) if (Math.abs(q.x - x) < 0.02 && Math.abs(q.z - z) < 0.02 && Math.abs(q.t - t) < 0.02) return q; const q = { x, z, t, on: new Set() }; nodes.push(q); return q; };
  const touch = (q, ...es) => { for (const e of es) if (!q.on.has(e)) { q.on.add(e); E[e].nodes.push(q); } };
  // a corner of the shrinking outline: between wall a and wall b, at q + v t
  const corner = (a, b, x, z, t) => {  const v = pace(E[a].nx, E[a].nz, E[b].nx, E[b].nz); return { a, b, v, qx: v ? x - v[0] * t : x, qz: v ? z - v[1] * t : z, in: cross(E[a].dx, E[a].dz, E[b].dx, E[b].dz) < -1e-3 }; };
  let loops = [[]];
  for (let i = 0; i < n; i++) { const a = E[(i + n - 1) % n], b = E[i], det = cross(a.nx, a.nz, b.nx, b.nz), ok = Math.abs(det) > 0.02; loops[0].push(corner((i + n - 1) % n, i, ok ? (a.c * b.nz - b.c * a.nz) / det : P[i * 2], ok ? (b.c * a.nx - a.c * b.nx) / det : P[i * 2 + 1], 0)); }
  let now = 0, top = 0, guard = 0;
  const at = (c, t) => [c.qx + c.v[0] * t, c.qz + c.v[1] * t];
  while (loops.length && guard++ < 6 * n + 20) {
    // the next thing to happen in the first loop left
    const L = loops[0], m = L.length;
    if (m <= 2) {                                     // two walls have met along a ridge: its ends are nodes already
      if (m === 2) for (const c of L) if (c.v) { const [x, z] = at(c, now); const q = node(x, z, now); touch(q, c.a, c.b, L[0].a, L[1].a); }
      loops.shift(); now = loops.length ? loops[0].t ?? 0 : now; continue;
    }
    const flat = L.findIndex((c) => !c.v);
    if (flat >= 0) {                                  // two facing walls have met here: a ridge runs from this corner to the nearer of the next two
      const c = L[flat], h = (flat + m - 1) % m, k = (flat + 1) % m, p = L[h], q = L[k]; if (!p.v || !q.v) return null;
      const [px, pz] = at(p, now), [qx, qz] = at(q, now), dp = Math.hypot(px - c.qx, pz - c.qz), dq = Math.hypot(qx - c.qx, qz - c.qz);
      touch(node(c.qx, c.qz, now), c.a, c.b);
      const far = dq <= dp ? { x: qx, z: qz, a: c.a, b: q.b, drop: k } : { x: px, z: pz, a: p.a, b: c.b, drop: h };
      touch(node(far.x, far.z, now), c.a, c.b, far.a, far.b);
      const nc = corner(far.a, far.b, far.x, far.z, now), M = []; for (let u = 0; u < m; u++) if (u === flat) M.push(nc); else if (u !== far.drop) M.push(L[u]);
      M.t = now; loops[0] = M; continue;
    }
    let best = Infinity, ev = null; const t0 = L.t ?? 0;
    for (let i = 0; i < m; i++) {
      const c = L[i], d = L[(i + 1) % m], e = E[c.b];
      // the wall between them shrinks to nothing
      const s0 = (d.qx - c.qx) * e.dx + (d.qz - c.qz) * e.dz, sv = (d.v[0] - c.v[0]) * e.dx + (d.v[1] - c.v[1]) * e.dz;
      if (sv < -1e-9) { const t = -s0 / sv; if (t > t0 - 1e-6 && t < best - 1e-7) { best = t; ev = { i }; } }
      if (!c.in) continue;
      // a corner pointing inwards runs into a wall
      for (let j = 0; j < m; j++) {
        const f = L[j], g = L[(j + 1) % m]; if (f === c || g === c) continue; const w = E[f.b];
        const k = w.nx * c.v[0] + w.nz * c.v[1] - 1; if (k > -1e-9) continue;
        const t = (w.c - w.nx * c.qx - w.nz * c.qz) / k; if (!(t > t0 - 1e-6 && t < best - 1e-7)) continue;
        const [x, z] = at(c, t), [fx, fz] = at(f, t), [gx, gz] = at(g, t), s = x * w.dx + z * w.dz;
        if (s < fx * w.dx + fz * w.dz - 1e-4 || s > gx * w.dx + gz * w.dz + 1e-4) continue;
        best = t; ev = { i, j };
      }
    }
    if (!ev || !(best < 1e4)) return null;
    now = Math.max(best, t0); top = Math.max(top, now);
    const c = L[ev.i], [x, z] = at(c, now);
    if (ev.j === undefined) {
      const d = L[(ev.i + 1) % m], q = node(x, z, now); touch(q, c.a, c.b, d.b);
      if (m === 3) { for (const o of L) touch(q, o.a, o.b); loops.shift(); continue; }
      const nc = corner(c.a, d.b, x, z, now), M = []; for (let k = 0; k < m; k++) { if (k === ev.i) M.push(nc); else if (k !== (ev.i + 1) % m) M.push(L[k]); }
      M.t = now; loops[0] = M;
    } else {
      const w = L[ev.j].b, q = node(x, z, now); touch(q, c.a, c.b, w);
      // two loops: from the corner on to the wall, and from the wall back to the corner
      const A = [corner(w, c.b, x, z, now)], B = [corner(c.a, w, x, z, now)];
      for (let k = (ev.i + 1) % m; ; k = (k + 1) % m) { A.push(L[k]); if (k === ev.j) break; if (A.length > m) return null; }
      for (let k = (ev.j + 1) % m; k !== ev.i; k = (k + 1) % m) { B.push(L[k]); if (B.length > m) return null; }
      A.t = B.t = now; loops.splice(0, 1, A, B);
    }
  }
  if (loops.length) return null;
  // an end wall whose face is one triangle: stand it up, and carry the ridge out over it
  const gables = {};
  if (gable) for (let i = 0; i < n; i++) {
    const e = E[i], a = E[(i + n - 1) % n], b = E[(i + 1) % n]; if (e.nodes.length !== 1 || !gable(i)) continue;
    const q = e.nodes[0]; if (q.on.size !== 3 || a.dx * b.dx + a.dz * b.dz > -0.86) continue;                // (the walls either side must run nearly the same way)
    let rx = b.dx - a.dx, rz = b.dz - a.dz; const l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l;              // the way the ridge runs
    const k = e.nx * rx + e.nz * rz; if (Math.abs(k) < 0.5) continue;
    const s = (e.c - e.nx * q.x - e.nz * q.z) / k, g = { x: q.x + rx * s, z: q.z + rz * s, t: q.t }, i1 = (i + 1) % n;
    const f = ((g.x - P[i * 2]) * e.dx + (g.z - P[i * 2 + 1]) * e.dz) / Math.hypot(P[i1 * 2] - P[i * 2], P[i1 * 2 + 1] - P[i * 2 + 1]); if (f < 0.2 || f > 0.8) continue;
    q.x = g.x; q.z = g.z; q.t = g.t; gables[i] = [g.x, g.z, g.t];
  }
  // each wall's face: its foot, then its nodes from the far end back to the near one (a face never doubles back along its wall)
  const faces = []; let sum = 0;
  for (let i = 0; i < n; i++) {
    const e = E[i], j = (i + 1) % n; if (gables[i]) { faces.push(null); continue; }
    if (!e.nodes.length) return null;
    const s = (q) => q.x * e.dx + q.z * e.dz, up = e.nodes.slice().sort((p, q) => s(q) - s(p) || p.t - q.t), f = [P[i * 2], P[i * 2 + 1], 0, P[j * 2], P[j * 2 + 1], 0];
    for (const q of up) f.push(q.x, q.z, q.t);
    let A = 0; for (let k = 0, m = f.length / 3; k < m; k++) { const o = (k + 1) % m; A += cross(f[k * 3], f[k * 3 + 1], f[o * 3], f[o * 3 + 1]) / 2; }
    if (A < -0.05) return null; sum += A; faces.push(f);
  }
  if (Math.abs(sum - area) > 0.02 * area + 0.3) return null;             // the faces must cover the outline, once
  return { faces, gables, top };
}
