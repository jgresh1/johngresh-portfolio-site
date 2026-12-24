// skins.js — what the walls and roofs are made of, close up: brick, render, cut stone, boards, tiles, slates, sheet
// iron, gravel. Made here in numbers, once, in a worker; there are no picture files. Each is a square that repeats
// without a seam; facade.js breaks the repeat up again with the place on the wall.
//
// A layer holds, for every dot: which way the surface leans (red, green), how light it is against the building's own
// colour (blue, 128 is just that colour) and how rough (alpha). SPAN is how many metres a layer covers.
export const SKIN = { STUCCO: 0, BRICK: 1, STONE: 2, CONCRETE: 3, METAL: 4, SIDING: 5, BLOCK: 6, WOOD: 7, SHINGLE: 8, PANTILE: 9, SLATE: 10, SEAM: 11, IRON: 12, GRAVEL: 13, MEMBRANE: 14, SLAB: 15 };
export const SPAN = [2.4, 1.8, 3.6, 3.6, 2.4, 2.4, 2.4, 2.4, 2.4, 2.4, 2.4, 2.4, 2.4, 1.8, 4.8, 4.8];
export const LAYERS = 16;

export function makeSkins(N) {
  const px = N * N, out = new Uint8Array(px * 4 * LAYERS), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let seed = 7; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  // a smooth noise that repeats every N dots, `cells` lumps across, and sums of it
  const lumps = (cx, cy = cx) => { const g = new Float32Array(cx * cy); for (let i = 0; i < g.length; i++) g[i] = rand(); const o = new Float32Array(px); for (let y = 0; y < N; y++) { const v = (y / N) * cy, j = Math.floor(v), f = v - j, b = f * f * (3 - 2 * f), r0 = (j % cy) * cx, r1 = ((j + 1) % cy) * cx; for (let x = 0; x < N; x++) { const u = (x / N) * cx, i = Math.floor(u), e = u - i, a = e * e * (3 - 2 * e), i0 = i % cx, i1 = (i + 1) % cx; o[y * N + x] = mix(mix(g[r0 + i0], g[r0 + i1], a), mix(g[r1 + i0], g[r1 + i1], a), b); } } return o; };
  const sum = (...L) => { const o = new Float32Array(px); let w = 0; for (const [a, k] of L) { w += k; for (let i = 0; i < px; i++) o[i] += a[i] * k; } for (let i = 0; i < px; i++) o[i] /= w; return o; };
  const n4 = lumps(4), n9 = lumps(9), n19 = lumps(19), n41 = lumps(41), n83 = lumps(83), n160 = lumps(Math.min(160, N >> 1)), n256 = lumps(N >> 1);
  const cloud = sum([n4, 1], [n9, 0.7], [n19, 0.45]), grain = sum([n83, 0.6], [n160, 0.8], [n256, 1]), mid = sum([n19, 1], [n41, 0.8], [n83, 0.5]), streak = lumps(90, 3), vstreak = sum([streak, 1], [lumps(37, 2), 1]);
  const H = new Float32Array(px), A = new Float32Array(px), R = new Float32Array(px), hash = (a, b, c) => { let h = (Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647 - 58)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // write a layer: H in metres, A lightness (1 the building's colour), R roughness
  const layer = (k, f, deep = 1) => {
    const m = SPAN[k] / N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(y * N + x, x * m, y * m, x, y);
    // (the average is kept at the building's own colour, so nothing changes shade as it is left behind)
    let s = 0; for (let i = 0; i < px; i++) s += A[i]; s = px / s;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, gx = (H[y * N + ((x + 1) % N)] - H[y * N + ((x + N - 1) % N)]) / (2 * m), gy = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) / (2 * m), l = 1 / Math.hypot(gx * deep, gy * deep, 1), o = (k * px + i) * 4;
      out[o] = clamp(Math.round((-gx * deep * l * 0.5 + 0.5) * 255), 0, 255); out[o + 1] = clamp(Math.round((-gy * deep * l * 0.5 + 0.5) * 255), 0, 255); out[o + 2] = clamp(Math.round(A[i] * s * 128), 0, 255); out[o + 3] = clamp(Math.round(R[i] * 255), 0, 255);
    }
  };
  // masonry in courses: how far a spot is from the nearest joint, and which unit it is in
  const unit = { d: 0, h: 0, u: 0, v: 0 };
  const course = (x, y, w, h, span, shift, salt) => { const r = Math.floor(y / h), nr = Math.round(span / h), nc = Math.round(span / w), q = x / w + (r % 2 ? shift : 0), c = Math.floor(q); unit.u = q - c; unit.v = y / h - r; unit.d = Math.min(Math.min(unit.u, 1 - unit.u) * w, Math.min(unit.v, 1 - unit.v) * h); unit.h = hash(((c % nc) + nc) % nc, r % nr, salt); return unit; };
  layer(SKIN.STUCCO, (i) => { H[i] = 0.0022 * grain[i] + 0.004 * n41[i] + 0.006 * n9[i]; A[i] = 0.93 + 0.08 * cloud[i] + 0.10 * (grain[i] - 0.5); R[i] = 0.9 + 0.08 * grain[i]; });
  layer(SKIN.BRICK, (i, x, y) => {
    const u = course(x, y, 0.225, 0.075, 1.8, 0.5, 3), j = step(0.0025, 0.0075, u.d + 0.0022 * (grain[i] - 0.5)); H[i] = 0.007 * j + 0.0022 * grain[i] * (0.4 + j) + 0.0012 * u.h;
    A[i] = mix(1.22 + 0.10 * (grain[i] - 0.5), (0.74 + 0.46 * u.h + (u.h > 0.92 ? -0.22 : 0)) * (0.9 + 0.2 * mid[i]) + 0.16 * (grain[i] - 0.5), j); R[i] = 0.88 + 0.1 * grain[i]; });
  layer(SKIN.STONE, (i, x, y) => { const u = course(x, y, 0.6, 0.3, 3.6, 0.5, 11), j = step(0.002, 0.008, u.d); H[i] = 0.006 * j + 0.0018 * grain[i] + 0.003 * n41[i]; A[i] = (0.90 + 0.15 * u.h + 0.12 * (cloud[i] - 0.5) + 0.12 * (grain[i] - 0.5) + 0.10 * (n41[i] - 0.5)) * mix(0.72, 1, j); R[i] = 0.82 + 0.12 * grain[i]; });
  layer(SKIN.CONCRETE, (i, x, y) => { const px3 = Math.min(x % 1.8, 1.8 - (x % 1.8)), py = Math.min(y % 1.2, 1.2 - (y % 1.2)), j = step(0.003, 0.009, Math.min(px3, py)), hx = ((x + 0.45) % 0.9) - 0.45, hy = ((y + 0.3) % 0.6) - 0.3, hole = 1 - step(0.010, 0.014, Math.hypot(hx - 0.0, hy)); H[i] = 0.004 * j - 0.008 * hole + 0.0009 * grain[i]; A[i] = (0.92 + 0.16 * (cloud[i] - 0.3) + 0.10 * (vstreak[i] - 0.5) + 0.06 * (grain[i] - 0.5) - 0.10 * step(0.72, 0.8, n83[i])) * mix(0.74, 1, j) * (1 - 0.45 * hole); R[i] = 0.78 + 0.14 * mid[i]; }, 0.9);
  layer(SKIN.METAL, (i, x, y) => { const f = (x % 0.2) / 0.2, rib = step(0.08, 0.2, f) * (1 - step(0.42, 0.54, f)), lap = step(0, 0.004, Math.abs((x % 1.2) - 0.002)); H[i] = 0.022 * rib + 0.0004 * mid[i]; A[i] = 0.97 + 0.04 * rib + 0.05 * (vstreak[i] - 0.5) - 0.12 * (1 - lap); R[i] = 0.46 + 0.14 * vstreak[i]; }, 0.8);
  layer(SKIN.SIDING, (i, x, y) => { const f = (y % 0.15) / 0.15, r = Math.floor(y / 0.15), b = (x + 2.4 * hash(r, 1, 5)) % 2.4, but = 1 - step(0.001, 0.004, Math.min(b, 2.4 - b)); H[i] = 0.013 * (1 - f) + 0.0006 * lumpsAt(i) - 0.004 * but; A[i] = (0.97 + 0.05 * hash(r, 2, 9) + 0.05 * (n160[i] - 0.5)) * (1 - 0.42 * step(0.90, 0.985, f)) * (1 - 0.35 * but); R[i] = 0.62 + 0.14 * mid[i]; });
  layer(SKIN.BLOCK, (i, x, y) => { const u = course(x, y, 0.3, 0.2, 2.4, 0.5, 23), e = u.d + 0.010 * (mid[i] - 0.5), j = step(0.006, 0.016, e), rib = 0.5 + 0.5 * Math.cos((y / 0.2) * Math.PI * 10); H[i] = 0.008 * j + 0.0035 * rib * j + 0.003 * mid[i]; A[i] = mix(1.30 + 0.2 * (mid[i] - 0.5), (0.80 + 0.34 * u.h) * (0.94 + 0.08 * rib) + 0.14 * (grain[i] - 0.5), j) * (0.9 + 0.2 * cloud[i]); R[i] = 0.92; });
  layer(SKIN.WOOD, (i, x, y) => { const f = (x % 0.15) / 0.15, c = Math.floor(x / 0.15), j = step(0.02, 0.08, Math.min(f, 1 - f)); H[i] = 0.006 * j + 0.0012 * vstreak[i]; A[i] = (0.82 + 0.26 * hash(c, 3, 3) + 0.22 * (vstreak[i] - 0.5) + 0.10 * (n83[i] - 0.5)) * mix(0.42, 1, j); R[i] = 0.78 + 0.1 * vstreak[i]; });
  layer(SKIN.SHINGLE, (i, x, y) => { const u = course(x, y, 0.3, 0.15, 2.4, 0.37, 31), lip = 1 - u.v, cut = step(0.004, 0.010, Math.min(u.u, 1 - u.u) * 0.3), sub = hash(Math.floor((x / 0.075) % 32), Math.floor(y / 0.15), 4); H[i] = 0.006 * lip * cut + 0.0016 * n256[i]; A[i] = (0.80 + 0.22 * u.h + 0.16 * sub + 0.34 * (n256[i] - 0.5) + 0.10 * (cloud[i] - 0.5)) * (1 - 0.38 * step(0.88, 0.99, u.v)) * mix(0.55, 1, cut); R[i] = 0.96; });
  layer(SKIN.PANTILE, (i, x, y) => { const fx = (x % 0.2) / 0.2, c = Math.floor(x / 0.2), fy = (y % 0.3) / 0.3, r = Math.floor(y / 0.3), h = hash(c % 12, r % 8, 41), S = fx < 0.62 ? Math.sin((fx / 0.62) * Math.PI) : -0.35 * Math.sin(((fx - 0.62) / 0.38) * Math.PI); H[i] = 0.034 * S + 0.020 * (1 - fy) + 0.0014 * grain[i] + 0.004 * h; A[i] = (0.72 + 0.44 * h + 0.18 * (cloud[i] - 0.5) + 0.12 * (grain[i] - 0.5) - 0.20 * step(0.62, 0.76, n41[i])) * (S > 0 ? 1 : 0.62) * (1 - 0.45 * step(0.88, 1, fy)); R[i] = 0.86; }, 0.85);
  layer(SKIN.SLATE, (i, x, y) => { const u = course(x, y, 0.3, 0.2, 2.4, 0.5, 53), cut = step(0.002, 0.006, Math.min(u.u, 1 - u.u) * 0.3); H[i] = 0.008 * (1 - u.v) * cut + 0.0012 * n41[i] + 0.003 * u.h; A[i] = (0.78 + 0.34 * u.h + 0.10 * (mid[i] - 0.5)) * (1 - 0.4 * step(0.9, 1, u.v)) * mix(0.5, 1, cut); R[i] = 0.55 + 0.25 * u.h; });
  layer(SKIN.SEAM, (i, x) => { const f = Math.min(x % 0.4, 0.4 - (x % 0.4)), s = 1 - step(0.006, 0.014, f); H[i] = 0.026 * s + 0.0016 * n9[i]; A[i] = 0.96 + 0.08 * (vstreak[i] - 0.5) + 0.05 * (cloud[i] - 0.5) + 0.05 * s; R[i] = 0.42 + 0.16 * cloud[i]; }, 0.8);
  layer(SKIN.IRON, (i, x, y) => { const w = Math.cos((x / 0.075) * Math.PI * 2), c = Math.floor(x / 0.8), sheet = hash(c % 3, Math.floor(y / 1.2) % 2, 61), rust = step(0.50, 0.74, 0.5 * cloud[i] + 0.35 * vstreak[i] + 0.25 * mid[i] + 0.22 * (sheet - 0.5)), lap = 1 - step(0.004, 0.02, Math.min(x % 0.8, y % 1.2)); H[i] = 0.009 * w + 0.002 * mid[i]; A[i] = (0.88 + 0.26 * sheet + 0.05 * w) * mix(1, 0.62, rust) * (1 - 0.3 * lap); R[i] = mix(0.55, 0.92, rust); }, 0.8);
  { // gravel: a heap of round stones, each its own shade
    H.fill(0); A.fill(0.62); const k = N / SPAN[SKIN.GRAVEL], many = Math.floor(5200 * (N / 512) ** 0.6); for (let q = 0; q < many; q++) { const cx = rand() * N, cy = rand() * N, r = (0.008 + 0.012 * rand() * rand()) * k, lift = 0.004 + 0.012 * (q / many), t = 0.66 + 0.7 * rand() * rand(), e = 0.7 + 0.6 * rand(); for (let v = Math.floor(-r); v <= r; v++) for (let u = Math.floor(-r); u <= r; u++) { const d = Math.hypot(u * e, v) / r; if (d >= 1) continue; const i = ((Math.floor(cy + v) + N) % N) * N + ((Math.floor(cx + u) + N) % N), h = lift + 0.006 * Math.sqrt(1 - d * d); if (h > H[i]) { H[i] = h; A[i] = t; } } }
    const a = A.slice(), h = H.slice(); layer(SKIN.GRAVEL, (i) => { H[i] = h[i]; A[i] = a[i] * (0.86 + 0.28 * cloud[i]); R[i] = 0.95; }, 0.8); }
  layer(SKIN.MEMBRANE, (i, x, y) => { const s = 1 - step(0.004, 0.02, Math.min(x % 1.6, 1.6 - (x % 1.6))), e = 1 - step(0.004, 0.02, Math.min(y % 4.8, 4.8 - (y % 4.8))), pond = step(0.56, 0.62, cloud[i]) * (1 - step(0.64, 0.74, cloud[i])); H[i] = 0.004 * Math.max(s, e) + 0.006 * n9[i] + 0.0006 * grain[i]; A[i] = 0.94 + 0.20 * (cloud[i] - 0.5) - 0.12 * pond - 0.08 * Math.max(s, e) + 0.08 * (mid[i] - 0.5) + 0.05 * (grain[i] - 0.5); R[i] = 0.7 + 0.15 * mid[i]; }, 0.7);
  layer(SKIN.SLAB, (i, x, y) => { const j = 1 - step(0.004, 0.012, Math.min(Math.min(x % 2.4, 2.4 - (x % 2.4)), Math.min(y % 2.4, 2.4 - (y % 2.4)))), crack = 1 - step(0.004, 0.016, Math.abs(n9[i] - 0.5)); H[i] = -0.004 * j - 0.0016 * crack + 0.002 * grain[i] + 0.004 * n19[i]; A[i] = 0.86 + 0.42 * (cloud[i] - 0.45) + 0.14 * (mid[i] - 0.5) + 0.12 * (grain[i] - 0.5) - 0.18 * j - 0.12 * crack; R[i] = 0.88; });
  return out;
  function lumpsAt(i) { return n160[i]; }
}
