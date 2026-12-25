// unpack.worker.js: turns the YB-49's file (tools/pack_yb49.mjs) into what the graphics card wants, beside the page.
// Things that stand in many places (screws, nuts, the eight engines) are in the file once; here they are set where they stand.
// Points are numbered as the triangles first use them, so when one comes up the corners before it are known: a new point across an edge from the
// last triangle is expected where a parallelogram would have it, other new ones between the two known corners. The file holds the difference.
function guess(I, nv) {
  const G = new Int32Array(nv * 3); let hi = 0;
  for (let t = 0; t < I.length; t += 3) for (let j = 0; j < 3; j++) { const v = I[t + j]; if (v !== hi) continue; hi++;
    const a = I[t + (j + 1) % 3], b = I[t + (j + 2) % 3], ka = a < v, kb = b < v; let c = -1; if (ka && kb && t) { const p = I[t - 3], q = I[t - 2], r = I[t - 1]; if ((a === p || a === q || a === r) && (b === p || b === q || b === r)) c = p !== a && p !== b ? p : q !== a && q !== b ? q : r; }
    G[3 * v] = ka ? a : kb ? b : v - 1; G[3 * v + 1] = kb ? b : ka ? a : v - 1; G[3 * v + 2] = c; }
  return G;
}
const expect = (G, w, i, far) => { if (!i) return 0; const a = w[G[3 * i]], b = w[G[3 * i + 1]], c = G[3 * i + 2]; return far && c >= 0 ? a + b - w[c] : (a + b) >> 1; };
const whole = (b, off, n, cols, planes, G, far) => { const o = new Int32Array(n * cols), w = new Int32Array(n); for (let c = 0; c < cols; c++) { const p = off + c * planes * n; let v = 0; for (let i = 0; i < n; i++) { let z = b[p + i]; if (planes > 1) z += b[p + n + i] * 256; if (planes > 2) z += b[p + 2 * n + i] * 65536; if (G) v = expect(G, w, i, far); v += z & 1 ? -((z + 1) >> 1) : z >> 1; w[i] = o[i * cols + c] = v; } } return o; };
const small = (b, off, n, cols, steps, G) => { const o = new Uint8Array(n * cols), k = steps ? 255 / steps : 1, w = new Int32Array(n); for (let c = 0; c < cols; c++) { let v = 0; const p = off + c * n; for (let i = 0; i < n; i++) { if (G) v = expect(G, w, i, false); v = (v + b[p + i]) & 255; w[i] = v; o[i * cols + c] = Math.min(255, v * k); } } return o; };
const index = (b, off, n, o, at, add) => { let p = off, hi = 0; for (let i = 0; i < n; i++) { let v = b[p++], d = v & 127, s = 7; while (v & 128) { v = b[p++]; d |= (v & 127) << s; s += 7; } o[at + i] = add + hi - d; if (d === 0) hi++; } };
const floats = (b, off, n) => { const u = new Uint8Array(n * 4); for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) u[4 * i + k] = b[off + k * n + i]; return new Float32Array(u.buffer); };

const room = (nv, nt, uv, lite) => ({ pos: new Float32Array(nv * 3), nor: lite ? null : new Int16Array(nv * 4), col: lite ? null : new Uint8Array(nv * 4), sh: lite ? null : new Uint8Array(nv * 4), mj: new Uint16Array(nv * 2), uv: uv ? new Float32Array(nv * 2) : null, idx: nv > 65535 ? new Uint32Array(nt * 3) : new Uint16Array(nt * 3) });
function put(b, e, J, o, v0, t0, uv, lite) {
  const n = e.nv, I = new Uint32Array(e.nt * 3), s = e.sp; index(b, e.i, e.nt * 3, I, 0, 0); const G = guess(I, n), q = whole(b, e.p, n, 3, 3, G, true); for (let i = 0, k = v0 * 3; i < n * 3; i++, k++) o.pos[k] = q[i] * s; for (let i = 0, k = t0 * 3; i < I.length; i++, k++) o.idx[k] = I[i] + v0;
  for (let r = 0, i = v0; r < e.runs.length; r += 3) for (let k = 0; k < e.runs[r]; k++, i++) { o.mj[2 * i] = e.runs[r + 1]; o.mj[2 * i + 1] = e.runs[r + 2]; } if (lite) return;
  if (e.j !== undefined) { const w = whole(b, e.j, n, 1, 2); for (let i = 0; i < n; i++) o.mj[2 * (v0 + i) + 1] = w[i]; }      // clothes: a joint for each point
  const w = whole(b, e.n, n, 2, 2, G, false); for (let i = 0; i < n; i++) { let x = w[2 * i] / e.qn * 2 - 1, y = w[2 * i + 1] / e.qn * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); } const k = 32767 / Math.sqrt(x * x + y * y + z * z), a = (v0 + i) * 4; o.nor[a] = x * k; o.nor[a + 1] = y * k; o.nor[a + 2] = z * k; }
  o.col.set(small(b, e.c, n, 4, J.qc, G), v0 * 4); if (e.s !== undefined) { const h = small(b, e.s, n, 3, J.qs, G); for (let i = 0; i < n; i++) { const a = (v0 + i) * 4; o.sh[a] = h[3 * i]; o.sh[a + 1] = h[3 * i + 1]; o.sh[a + 2] = h[3 * i + 2]; o.sh[a + 3] = o.col[a]; } }
  if (uv && e.u !== undefined) { const u = whole(b, e.u, n, 2, 3, G, true); for (let i = 0; i < n * 2; i++) o.uv[v0 * 2 + i] = u[i] * s; }
}
function unpack(b, J) {
  const P = J.protos.map((e) => { const o = room(e.nv, e.nt, e.u !== undefined); put(b, e, J, o, 0, 0, true); return o; });
  const chunks = J.chunks.map((e) => {
    const uv = e.k === 'skin', o = room(e.nvAll, e.ntAll, uv); let v = 0, t = 0; if (e.nv) { put(b, e, J, o, 0, 0, uv); v = e.nv; t = e.nt; }
    for (const r of e.rep) {
      const p = P[r.no], n = J.protos[r.no].nv, m = J.protos[r.no].nt * 3, R = r.r === undefined ? null : whole(b, r.r, r.count, 9, 2), T = R && whole(b, r.t, r.count, 3, 3), S = R && small(b, r.s, r.count, 4, 0), k = R ? r.size / 16383 : 1;
      for (let i = 0; i < r.count; i++) {
        if (!R) { o.pos.set(p.pos, v * 3); o.nor.set(p.nor, v * 4); o.sh.set(p.sh, v * 4); }
        else {
          const a = i * 9, X = T[3 * i] * J.qp, Y = T[3 * i + 1] * J.qp, Z = T[3 * i + 2] * J.qp, m0 = R[a] * k, m1 = R[a + 1] * k, m2 = R[a + 2] * k, m3 = R[a + 3] * k, m4 = R[a + 4] * k, m5 = R[a + 5] * k, m6 = R[a + 6] * k, m7 = R[a + 7] * k, m8 = R[a + 8] * k, l0 = m0 * m0 + m1 * m1 + m2 * m2, l1 = m3 * m3 + m4 * m4 + m5 * m5, l2 = m6 * m6 + m7 * m7 + m8 * m8;
          for (let j = 0; j < n; j++) {
            const x = p.pos[3 * j], y = p.pos[3 * j + 1], z = p.pos[3 * j + 2], w = (v + j) * 3, c = (v + j) * 4; o.pos[w] = m0 * x + m3 * y + m6 * z + X; o.pos[w + 1] = m1 * x + m4 * y + m7 * z + Y; o.pos[w + 2] = m2 * x + m5 * y + m8 * z + Z;
            const nx = p.nor[4 * j] / l0, ny = p.nor[4 * j + 1] / l1, nz = p.nor[4 * j + 2] / l2, qx = m0 * nx + m3 * ny + m6 * nz, qy = m1 * nx + m4 * ny + m7 * nz, qz = m2 * nx + m5 * ny + m8 * nz, q = 32767 / (Math.sqrt(qx * qx + qy * qy + qz * qz) || 1); o.nor[c] = qx * q; o.nor[c + 1] = qy * q; o.nor[c + 2] = qz * q;
            const up = .5 + .5 * qz * q / 32767, d = p.col[4 * j]; o.sh[c] = up * S[4 * i]; o.sh[c + 1] = (1 - up) * S[4 * i + 1]; o.sh[c + 2] = (1 - up) * S[4 * i + 2]; o.sh[c + 3] = d;
          }
        }
        o.col.set(p.col, v * 4); if (uv && p.uv) o.uv.set(p.uv, v * 2); for (let j = 0; j < n; j++) { o.mj[2 * (v + j)] = p.mj[2 * j]; o.mj[2 * (v + j) + 1] = r.joint; } if (R && S[4 * i + 3] < 255) for (let j = 0; j < n; j++) { const c = (v + j) * 4; o.col[c] = o.sh[c + 3] = o.col[c] * S[4 * i + 3] / 255; }
        for (let j = 0; j < m; j++) o.idx[t * 3 + j] = p.idx[j] + v; v += n; t += m / 3;
      }
    }
    return { ...o, g: e.g, k: e.k, two: e.two, box: e.box, tris: e.ntAll };
  });
  const shadow = room(J.shadow.nv, J.shadow.nt, false, true); put(b, J.shadow, J, shadow, 0, 0, false, true);
  return { chunks, shadow, mats: floats(b, J.mats.at, J.mats.n * 64), nMats: J.mats.n, lines: floats(b, J.lines.at, J.lines.n), bays: b.slice(J.bays.at, J.bays.at + J.bays.n) };
}
// The big triangles of the skin hang by their corners on the rims of drains, louvres and screws, and such a corner is dark, as the rim is, or looks sideways. Over a
// triangle a metre long that made a black spike. So a corner of a long triangle that belongs to something small (it has a short edge too) and is much darker or looks another way is given a point of its own:
// same place, with the direction, dirt and shade of the corners that lie in the skin.
function tidy(c) {
  const { pos: P, nor: N, idx: I, col: C } = c, nv = P.length / 3, LONG = .08 * .08, near = new Float32Array(nv).fill(1), more = [], had = new Map(), n = [0, 0, 0], ok = [false, false, false];
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3], x = P[3 * a] - P[3 * b], y = P[3 * a + 1] - P[3 * b + 1], z = P[3 * a + 2] - P[3 * b + 2], q = x * x + y * y + z * z; if (q < near[a]) near[a] = q; if (q < near[b]) near[b] = q; }
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2], uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz;
    if (uu < LONG && vv < LONG) continue; n[0] = uy * vz - uz * vy; n[1] = uz * vx - ux * vz; n[2] = ux * vy - uy * vx; const l = Math.hypot(...n); if (l < 1e-5) continue;       // (slivers have no direction of their own)
    let bad = 0, side = 0; for (let k = 0; k < 3; k++) { const i = I[t + k] * 4; side += (N[i] * n[0] + N[i + 1] * n[1] + N[i + 2] * n[2]) / l / 32767; } side = side < 0 ? -1 : 1; const light = Math.max(C[I[t] * 4], C[I[t + 1] * 4], C[I[t + 2] * 4]) - 70;
    for (let k = 0; k < 3; k++) { const i = I[t + k] * 4; ok[k] = near[I[t + k]] > .05 * .05 || ((N[i] * n[0] + N[i + 1] * n[1] + N[i + 2] * n[2]) / l / 32767 * side > .7 && C[i] > light); if (!ok[k]) bad++; } if (!bad) continue;
    for (let k = 0; k < 3; k++) { if (ok[k]) continue; const v = I[t + k], g = [0, 1, 2].filter((q) => ok[q]).map((q) => I[t + q]), key = v + ':' + g.join(); let w = had.get(key); if (w === undefined || bad === 3) { w = nv + more.length; had.set(key, w); const m = n.map((x) => x / l * side * 32767); more.push({ v, g, m, at: [] }); } more[w - nv].at.push(t + k); }
  }
  if (!more.length) return 0; const big = nv + more.length, grow = (A, size) => { if (!A) return A; const o = new A.constructor(big * size); o.set(A); return o; }, o = { pos: grow(P, 3), nor: grow(N, 4), col: grow(c.col, 4), sh: grow(c.sh, 4), mj: grow(c.mj, 2), uv: grow(c.uv, 2) }, X = big > 65535 && I instanceof Uint16Array ? new Uint32Array(I) : I;
  more.forEach(({ v, g, m, at }, i) => {
    const w = nv + i, of = (A, k) => g.reduce((s, x) => s + A[x * 4 + k], 0) / g.length; for (let k = 0; k < 3; k++) o.pos[3 * w + k] = P[3 * v + k]; for (let k = 0; k < 2; k++) { o.mj[2 * w + k] = c.mj[2 * v + k]; if (c.uv) o.uv[2 * w + k] = c.uv[2 * v + k]; }
    const way = g.length ? [of(N, 0), of(N, 1), of(N, 2)] : m, l = Math.hypot(...way), to = l > 24000 ? way.map((x) => x / l * 32767) : m; for (let k = 0; k < 3; k++) o.nor[4 * w + k] = to[k];      // (two that look away from each other: the triangle's own)
    // (no corner in the skin at all: the lightest of what is known of the place)
    for (let k = 0; k < 4; k++) { o.col[4 * w + k] = g.length ? of(c.col, k) : k === 0 ? Math.max(200, c.col[4 * v]) : k === 1 ? 0 : c.col[4 * v + k]; o.sh[4 * w + k] = g.length ? of(c.sh, k) : c.sh[4 * v + k]; }
    for (const q of at) X[q] = w;
  });
  Object.assign(c, o, { idx: X }); return more.length;
}
// Left of the cockpit a stringer runs straight for two and a half metres below skin that is curved, and came through it: a black line on the metal. What is dark there (nobody
// sees it, it lies inside the wing) goes 12 mm down.
function sink(c) { const { pos: P, sh: S } = c; let n = 0; for (let v = 0, q = 0; q < P.length; v += 4, q += 3) if (P[q] > 1.6 && P[q] < 3.05 && P[q + 1] > -4.3 && P[q + 1] < -1.79 && P[q + 2] > .5 && P[q + 2] < .66 && S[v] + S[v + 1] < 90) { P[q + 2] -= .012; n++; } return n; }
onmessage = ({ data: { buf, J } }) => { try { const r = unpack(new Uint8Array(buf), J), L = new Set(); for (const c of r.chunks) if (c.k === 'skin') { sink(c); tidy(c); } for (const o of [...r.chunks, r.shadow, r]) for (const k in o) if (ArrayBuffer.isView(o[k])) L.add(o[k].buffer); postMessage(r, [...L]); } catch (e) { postMessage({ error: String(e?.stack || e) }); } };
